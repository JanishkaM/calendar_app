import type { Task } from "@/types/task.type";

const DB_NAME = "reliance-calendar";
const DB_VERSION = 3;
const USER_STORE = "userTasks";
const COMPANY_STORE = "companyTasks";
const LEGACY_STORE = "tasks";
const LEGACY_STORAGE_KEY = "reliance-calendar-tasks";

type StoredTask = Task & { _syncPending?: boolean; _deleted?: boolean };
type SyncState = "syncing" | "synced" | "pending" | "offline" | "error" | "signed-out";

let database: Promise<IDBDatabase> | undefined;
let bootstrap: Promise<void> | undefined;
let activeSync: Promise<boolean> | undefined;
let syncAgain = false;
let listenersInstalled = false;
let hydratedForSession = false;
let databaseCleared = false;

function emitSyncState(state: SyncState, pending?: number) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("calendar:task-sync", { detail: { state, pending } }));
  }
}

function openDatabase() {
  if (!database) {
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = (event) => {
        const db = request.result;
        const transaction = request.transaction!;
        if (!db.objectStoreNames.contains(USER_STORE)) db.createObjectStore(USER_STORE, { keyPath: "id" });
        if (!db.objectStoreNames.contains(COMPANY_STORE)) db.createObjectStore(COMPANY_STORE, { keyPath: "id" });

        if (event.oldVersion < 2 && db.objectStoreNames.contains(LEGACY_STORE)) {
          const oldStore = transaction.objectStore(LEGACY_STORE);
          const cursorRequest = oldStore.openCursor();
          cursorRequest.onsuccess = () => {
            const cursor = cursorRequest.result;
            if (!cursor) {
              db.deleteObjectStore(LEGACY_STORE);
              return;
            }
            const task = cursor.value as Task;
            const kind = task.kind === "company" ? "company" : "personal";
            transaction.objectStore(kind === "company" ? COMPANY_STORE : USER_STORE)
              .put({ ...task, kind, _syncPending: true } satisfies StoredTask);
            cursor.continue();
          };
        }
      };
      request.onsuccess = () => {
        request.result.onversionchange = () => request.result.close();
        resolve(request.result);
      };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("Close other calendar tabs to upgrade local task storage."));
    });
  }
  return database;
}

async function readRows(): Promise<StoredTask[]> {
  if (databaseCleared) return [];
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([USER_STORE, COMPANY_STORE], "readonly");
    const userRequest = transaction.objectStore(USER_STORE).getAll();
    const companyRequest = transaction.objectStore(COMPANY_STORE).getAll();
    let users: StoredTask[] = [];
    let companies: StoredTask[] = [];
    userRequest.onsuccess = () => { users = userRequest.result as StoredTask[]; };
    companyRequest.onsuccess = () => { companies = companyRequest.result as StoredTask[]; };
    transaction.oncomplete = () => resolve([...users, ...companies]);
    transaction.onerror = () => reject(transaction.error);
  });
}

async function writeRows(tasks: StoredTask[]) {
  if (databaseCleared) throw new Error("Local tasks were cleared after sign-out.");
  const db = await openDatabase();
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction([USER_STORE, COMPANY_STORE], "readwrite");
    const users = transaction.objectStore(USER_STORE);
    const companies = transaction.objectStore(COMPANY_STORE);
    users.clear();
    companies.clear();
    for (const task of tasks) {
      (task.kind === "company" ? companies : users).put(task);
    }
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

function cleanForCompare(task: StoredTask) {
  const value = { ...task };
  delete value._syncPending;
  delete value._deleted;
  return value;
}

function isSameTask(a: StoredTask, b: StoredTask) {
  return JSON.stringify(cleanForCompare(a)) === JSON.stringify(cleanForCompare(b));
}

function ensureClientTimestamps(task: StoredTask): StoredTask {
  const now = new Date().toISOString();
  return {
    ...task,
    created_at: task.created_at || now,
    assignments: task.assignments?.map((assignment) => ({
      ...assignment,
      assigned_at: assignment.assigned_at || now,
      statusUpdates: (assignment.statusUpdates ?? []).map((update) => ({
        ...update,
        created_at: update.created_at || now,
      })),
    })),
    statusUpdates: task.statusUpdates?.map((update) => ({
      ...update,
      created_at: update.created_at || now,
    })),
    companyMessages: task.companyMessages?.map((message) => ({
      ...message,
      created_at: message.created_at || now,
    })),
  };
}

function installBackgroundSync() {
  if (listenersInstalled || typeof window === "undefined") return;
  listenersInstalled = true;
  window.addEventListener("online", () => void syncTasksToServer().catch(() => {}));
  window.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void syncTasksToServer().catch(() => {});
  });
}

export async function getTaskSyncStatus() {
  const rows = await readRows();
  return {
    pending: rows.filter((task) => task._syncPending).length,
    online: typeof navigator === "undefined" || navigator.onLine,
  };
}

async function ensureHydrated() {
  if (!bootstrap) {
    bootstrap = (async () => {
      try {
        const sessionResponse = await fetch("/api/auth/session", { cache: "no-store" });
        if (!sessionResponse.ok) return;
        const session = await sessionResponse.json();
        if (!session.authenticated) return;
        await hydrateTasksFromServer();
        hydratedForSession = true;
        await syncTasksToServer();
      } catch {
        const { pending } = await getTaskSyncStatus().catch(() => ({ pending: 0, online: false }));
        emitSyncState("error", pending);
      } finally {
        if (!hydratedForSession) bootstrap = undefined;
      }
    })();
  }
  await bootstrap;
}

export async function getTasks(): Promise<Task[]> {
  installBackgroundSync();
  if (databaseCleared) {
    const response = await fetch("/api/auth/session", { cache: "no-store" });
    const session = response.ok ? await response.json() : null;
    if (!session?.authenticated) return [];
    databaseCleared = false;
    bootstrap = undefined;
    hydratedForSession = false;
  }
  const legacyTasks = localStorage.getItem(LEGACY_STORAGE_KEY);
  if (legacyTasks) {
    const rows = await readRows();
    try {
      const migrated = JSON.parse(legacyTasks) as Task[];
      if (Array.isArray(migrated)) {
        const byId = new Map(rows.map((task) => [String(task.id), task]));
        for (const task of migrated) {
          if (task.id && !byId.has(String(task.id))) {
            const kind = task.kind === "company" ? "company" : "personal";
            byId.set(String(task.id), { ...task, kind, _syncPending: true });
          }
        }
        await writeRows([...byId.values()]);
      }
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch (error) {
      console.error("Failed to migrate legacy saved tasks:", error);
    }
  }
  await ensureHydrated();
  return (await readRows()).filter((task) => !task._deleted);
}

export async function saveTasks(tasks: Task[]) {
  installBackgroundSync();
  const previous = await readRows();
  const previousById = new Map(previous.map((task) => [String(task.id), task]));
  const nextById = new Map<string, StoredTask>();

  for (const task of tasks) {
    if (!task.id) continue;
    const id = String(task.id);
    const prior = previousById.get(id);
    const stored = { ...task } as StoredTask;
    if (!prior || !isSameTask(prior, stored)) stored._syncPending = true;
    else stored._syncPending = Boolean(prior._syncPending);
    delete stored._deleted;
    nextById.set(id, stored);
  }

  for (const prior of previous) {
    const id = String(prior.id);
    if (prior._deleted) nextById.set(id, prior);
    else if (!nextById.has(id)) nextById.set(id, { ...prior, _deleted: true, _syncPending: true });
  }
  const rows = [...nextById.values()];
  await writeRows(rows);
  const pending = rows.filter((task) => task._syncPending).length;
  emitSyncState(pending ? "pending" : "synced", pending);
  void syncTasksToServer().catch(() => {});
}

export async function hydrateTasksFromServer() {
  const response = await fetch("/api/tasks/sync", { cache: "no-store" });
  if (!response.ok) throw new Error(`Could not load remote tasks (${response.status}).`);
  const result = (await response.json()) as { tasks: Task[] };
  if (!Array.isArray(result.tasks)) throw new Error("Server returned invalid task data.");

  const existing = await readRows();
  const merged = new Map(result.tasks.map((task) => [String(task.id), { ...task } as StoredTask]));
  for (const task of existing) {
    if (task._syncPending || task._deleted) merged.set(String(task.id), task);
  }
  await writeRows([...merged.values()]);
  localStorage.removeItem(LEGACY_STORAGE_KEY);
}

export function syncTasksToServer(): Promise<boolean> {
  if (activeSync) {
    syncAgain = true;
    return activeSync;
  }
  activeSync = (async () => {
    do {
      syncAgain = false;
      const rows = await readRows();
      const pending = rows
        .filter((task) => task._syncPending)
        .map(ensureClientTimestamps);
      if (!pending.length) {
        emitSyncState("synced", 0);
        return true;
      }
      const normalized = new Map(pending.map((task) => [String(task.id), task]));
      await writeRows(rows.map((task) => normalized.get(String(task.id)) ?? task));
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        emitSyncState("offline", pending.length);
        return false;
      }
      emitSyncState("syncing", pending.length);
      const response = await fetch("/api/tasks/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tasks: pending }),
      });
      if (response.status === 401) {
        emitSyncState("signed-out", pending.length);
        return false;
      }
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error ?? `Task sync failed (${response.status}).`);
      }
      const current = await readRows();
      const currentById = new Map(current.map((task) => [String(task.id), task]));
      for (const sent of pending) {
        const id = String(sent.id);
        const now = currentById.get(id);
        if (now && isSameTask(now, sent)) {
          if (sent._deleted) currentById.delete(id);
          else currentById.set(id, { ...now, _syncPending: false });
        }
      }
      await writeRows([...currentById.values()]);
      const remaining = (await readRows()).filter((task) => task._syncPending).length;
      emitSyncState(remaining ? "pending" : "synced", remaining);
      if (remaining && !syncAgain) syncAgain = true;
    } while (syncAgain);
    return true;
  })().catch((error) => {
    void getTaskSyncStatus().then(({ pending }) => emitSyncState("error", pending));
    throw error;
  }).finally(() => {
    activeSync = undefined;
  });
  return activeSync;
}

export async function clearTasks() {
  databaseCleared = true;
  try {
    if (database) (await database).close();
    database = undefined;
    bootstrap = undefined;
    hydratedForSession = false;
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase(DB_NAME);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error("Close other calendar tabs before logging out."));
    });
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch (error) {
    databaseCleared = false;
    throw error;
  }
}
