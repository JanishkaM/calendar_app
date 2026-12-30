import { NextRequest, NextResponse } from "next/server";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { getSessionPrincipal, logAuthError, SESSION_COOKIE } from "@/lib/auth";
import { getMySqlPool } from "@/lib/mysql";
import { Task, TaskAssignment } from "@/types/task.type";

export const runtime = "nodejs";

const validStatuses = new Set(["pending", "in_progress", "shift", "done"]);
const validPriorities = new Set(["low", "medium", "high"]);

function clientTimestamp(value: unknown) {
  if (typeof value !== "string") throw new Error("Invalid client timestamp.");
  const timestamp = new Date(value);
  if (!Number.isFinite(timestamp.getTime())) throw new Error("Invalid client timestamp.");
  return timestamp;
}

function dateParts(value: unknown) {
  const date = String(value);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new Error("Invalid task date.");
  const [, year, month, day] = match;
  const parsed = new Date(Number(year), Number(month) - 1, Number(day));
  if (
    parsed.getFullYear() !== Number(year) ||
    parsed.getMonth() !== Number(month) - 1 ||
    parsed.getDate() !== Number(day)
  ) {
    throw new Error("Invalid task date.");
  }
  return { year: Number(year), month: Number(month), day: Number(day) };
}

function taskDate(task: Task) {
  const value = `${String(task.year).padStart(4, "0")}-${String(task.month).padStart(2, "0")}-${String(task.day).padStart(2, "0")}`;
  dateParts(value);
  return value;
}

function taskRow(row: RowDataPacket, kind: "personal" | "company"): Task {
  const date = dateParts(row.taskDate);
  return {
    id: row.clientId,
    remoteId: row.remoteId ?? row.id,
    kind,
    companyId: row.companyId,
    companyName: row.companyName,
    assignmentId: row.assignmentId,
    title: row.title,
    description: row.description ?? "",
    priority: row.priority,
    status: row.status,
    ...date,
    startTime: row.startTime,
    created_at: row.createdAt,
  };
}

async function readStatusUpdates(executor: PoolConnection, companyId: string | number) {
  const [rows] = await executor.execute<RowDataPacket[]>(
    `SELECT su.assignment_id AS assignmentId, su.client_update_id AS id,
            su.status, su.message, su.created_at AS createdAt, u.name AS authorName
       FROM task_status_updates su
       JOIN users u ON u.id = su.changed_by_user_id
      WHERE su.company_id = ?
      ORDER BY su.created_at, su.id`,
    [companyId]
  );
  const updates = new Map<string, NonNullable<Task["statusUpdates"]>>();
  for (const row of rows) {
    const key = String(row.assignmentId);
    const list = updates.get(key) ?? [];
    list.push({
      id: row.id,
      status: row.status,
      message: row.message ?? undefined,
      created_at: row.createdAt,
      authorName: row.authorName,
    });
    updates.set(key, list);
  }
  return updates;
}

async function readCompanyTasks(
  executor: PoolConnection,
  companyId: string | number
): Promise<Task[]> {
  const [taskRows] = await executor.execute<RowDataPacket[]>(
    `SELECT t.id AS remoteId, t.client_id AS clientId, t.company_id AS companyId,
            c.name AS companyName, t.title, t.description, t.priority,
            DATE_FORMAT(t.task_date, '%Y-%m-%d') AS taskDate,
            TIME_FORMAT(t.start_time, '%H:%i:%s') AS startTime,
            t.created_at AS createdAt
       FROM company_tasks t JOIN companies c ON c.id = t.company_id
      WHERE t.company_id = ?
      ORDER BY t.task_date, t.start_time, t.id`,
    [companyId]
  );
  const [assignmentRows] = await executor.execute<RowDataPacket[]>(
    `SELECT a.id AS assignmentId, a.task_id AS taskId, a.user_id AS userId,
            a.status, a.assigned_at AS assignedAt, u.name AS userName
       FROM task_assignments a JOIN users u ON u.id = a.user_id
      WHERE a.company_id = ?
      ORDER BY u.name, a.id`,
    [companyId]
  );
  const statusUpdates = await readStatusUpdates(executor, companyId);
  const taskIds = taskRows.map((row) => row.remoteId);
  const companyMessages = new Map<string, NonNullable<Task["companyMessages"]>>();
  if (taskIds.length) {
    const [messageRows] = await executor.execute<RowDataPacket[]>(
      `SELECT m.task_id AS taskId, m.client_message_id AS id, m.message,
              m.created_at AS createdAt, c.name AS authorName
         FROM company_task_messages m
         JOIN companies c ON c.id = m.company_id
        WHERE m.company_id = ? AND m.task_id IN (${taskIds.map(() => "?").join(", ")})
        ORDER BY m.created_at, m.id`,
      [companyId, ...taskIds]
    );
    for (const row of messageRows) {
      const list = companyMessages.get(String(row.taskId)) ?? [];
      list.push({ id: row.id, message: row.message, created_at: row.createdAt, authorName: row.authorName });
      companyMessages.set(String(row.taskId), list);
    }
  }
  const assignments = new Map<string, TaskAssignment[]>();
  for (const row of assignmentRows) {
    const taskKey = String(row.taskId);
    const list = assignments.get(taskKey) ?? [];
    list.push({
      id: row.assignmentId,
      userId: row.userId,
      userName: row.userName,
      assigned_at: row.assignedAt,
      status: row.status,
      statusUpdates: statusUpdates.get(String(row.assignmentId)) ?? [],
    });
    assignments.set(taskKey, list);
  }
  return taskRows.map((row) => {
    const members = assignments.get(String(row.remoteId)) ?? [];
    const statuses = members.map((member) => member.status);
    const status = !members.length || statuses.includes("pending")
      ? "pending"
      : statuses.includes("in_progress")
        ? "in_progress"
        : statuses.includes("shift")
          ? "shift"
          : "done";
    return {
      ...taskRow(row, "company"),
      status,
      assignedUserIds: members.map((member) => member.userId),
      assignments: members,
      statusUpdates: members.flatMap((member) => member.statusUpdates),
      companyMessages: companyMessages.get(String(row.remoteId)) ?? [],
    };
  });
}

async function readUserTasks(
  executor: PoolConnection,
  userId: string | number
): Promise<Task[]> {
  const [personalRows] = await executor.execute<RowDataPacket[]>(
    `SELECT client_id AS clientId, id AS remoteId, title, description, priority, status,
            DATE_FORMAT(task_date, '%Y-%m-%d') AS taskDate,
            TIME_FORMAT(start_time, '%H:%i:%s') AS startTime, created_at AS createdAt
       FROM user_tasks WHERE user_id = ?
      ORDER BY task_date, start_time, id`,
    [userId]
  );
  const personalTasks = personalRows.map((row) => taskRow(row, "personal"));
  if (personalRows.length) {
    const [personalUpdates] = await executor.execute<RowDataPacket[]>(
      `SELECT su.task_id AS taskId, su.client_update_id AS id, su.status,
              su.message, su.created_at AS createdAt, u.name AS authorName
         FROM user_task_status_updates su
         JOIN users u ON u.id = su.user_id
        WHERE su.user_id = ? AND su.task_id IN (${personalRows.map(() => "?").join(", ")})
        ORDER BY su.created_at, su.id`,
      [userId, ...personalRows.map((row) => row.remoteId)]
    );
    const updatesByTask = new Map<string, NonNullable<Task["statusUpdates"]>>();
    for (const row of personalUpdates) {
      const list = updatesByTask.get(String(row.taskId)) ?? [];
      list.push({
        id: row.id,
        status: row.status,
        message: row.message ?? undefined,
        created_at: row.createdAt,
        authorName: row.authorName,
      });
      updatesByTask.set(String(row.taskId), list);
    }
    for (const task of personalTasks) {
      task.statusUpdates = updatesByTask.get(String(task.remoteId)) ?? [];
    }
  }
  const [assignedRows] = await executor.execute<RowDataPacket[]>(
    `SELECT t.id AS remoteId, t.client_id AS clientId, t.company_id AS companyId,
            c.name AS companyName, t.title, t.description, t.priority,
            DATE_FORMAT(t.task_date, '%Y-%m-%d') AS taskDate,
            TIME_FORMAT(t.start_time, '%H:%i:%s') AS startTime,
            t.created_at AS createdAt, a.assigned_at AS assignedAt,
            a.id AS assignmentId, a.status,
            u.id AS userId, u.name AS userName
       FROM task_assignments a
        JOIN company_tasks t ON t.id = a.task_id AND t.company_id = a.company_id
       JOIN companies c ON c.id = t.company_id
       JOIN users u ON u.id = a.user_id
      WHERE a.user_id = ?
      ORDER BY t.task_date, t.start_time, t.id`,
    [userId]
  );
  if (!assignedRows.length) return personalTasks;

  const companyIds = [...new Set(assignedRows.map((row) => String(row.companyId)))];
  const taskIds = [...new Set(assignedRows.map((row) => String(row.remoteId)))];
  const taskPlaceholders = taskIds.map(() => "?").join(", ");
  const [updateRows] = await executor.execute<RowDataPacket[]>(
    `SELECT su.assignment_id AS assignmentId, su.client_update_id AS id, su.status,
            su.message, su.created_at AS createdAt, u.name AS authorName
       FROM task_status_updates su
       JOIN users u ON u.id = su.changed_by_user_id
       WHERE su.changed_by_user_id = ? AND su.company_id IN (${companyIds.map(() => "?").join(", ")})
      ORDER BY su.created_at, su.id`,
    [userId, ...companyIds]
  );
  const updates = new Map<string, NonNullable<Task["statusUpdates"]>>();
  for (const row of updateRows) {
    const list = updates.get(String(row.assignmentId)) ?? [];
    list.push({
      id: row.id,
      status: row.status,
      message: row.message ?? undefined,
      created_at: row.createdAt,
      authorName: row.authorName,
    });
    updates.set(String(row.assignmentId), list);
  }
  const [messageRows] = await executor.execute<RowDataPacket[]>(
    `SELECT m.task_id AS taskId, m.client_message_id AS id, m.message,
            m.created_at AS createdAt, c.name AS authorName
       FROM company_task_messages m
       JOIN companies c ON c.id = m.company_id
      WHERE m.task_id IN (${taskPlaceholders})
      ORDER BY m.created_at, m.id`,
    taskIds
  );
  const companyMessages = new Map<string, NonNullable<Task["companyMessages"]>>();
  for (const row of messageRows) {
    const list = companyMessages.get(String(row.taskId)) ?? [];
    list.push({ id: row.id, message: row.message, created_at: row.createdAt, authorName: row.authorName });
    companyMessages.set(String(row.taskId), list);
  }
  return [
    ...personalTasks,
    ...assignedRows.map((row) => {
      const task = taskRow(row, "company");
      task.assignmentId = row.assignmentId;
      task.status = row.status;
      task.companyMessages = companyMessages.get(String(row.remoteId)) ?? [];
      task.assignedUserIds = [row.userId];
      task.statusUpdates = updates.get(String(row.assignmentId)) ?? [];
      task.assignments = [{
        id: row.assignmentId,
        userId: row.userId,
        userName: row.userName,
        assigned_at: row.assignedAt,
        status: row.status,
        statusUpdates: task.statusUpdates,
      }];
      return task;
    }),
  ];
}

export async function GET(request: NextRequest) {
  let connection: PoolConnection | undefined;
  try {
    const principal = await getSessionPrincipal(request.cookies.get(SESSION_COOKIE)?.value);
    if (!principal) {
      return NextResponse.json({ error: "Please log in to sync tasks." }, { status: 401 });
    }
    connection = await getMySqlPool().getConnection();
    await connection.query("SET time_zone = '+00:00'");
    const tasks = principal.type === "company"
      ? await readCompanyTasks(connection, principal.id)
      : await readUserTasks(connection, principal.id);
    return NextResponse.json({ tasks });
  } catch (error) {
    logAuthError("task-sync-read", error);
    return NextResponse.json({ error: "We couldn’t load your saved tasks." }, { status: 500 });
  } finally {
    connection?.release();
  }
}

export async function POST(request: NextRequest) {
  let body: { tasks?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid task sync data." }, { status: 400 });
  }
  if (!Array.isArray(body.tasks) || body.tasks.length > 1000) {
    return NextResponse.json({ error: "Task data is invalid or too large." }, { status: 400 });
  }

  const tasks = body.tasks as Task[];
  let connection: PoolConnection | undefined;
  let inTransaction = false;
  try {
    const principal = await getSessionPrincipal(request.cookies.get(SESSION_COOKIE)?.value);
    if (!principal) {
      return NextResponse.json({ error: "Please log in to sync tasks." }, { status: 401 });
    }
    connection = await getMySqlPool().getConnection();
    await connection.query("SET time_zone = '+00:00'");
    await connection.beginTransaction();
    inTransaction = true;

    if (principal.type === "company") {
      for (const task of tasks.filter((item) => item.kind === "company")) {
        const clientId = String(task.id ?? "");
        if (task._deleted) {
          if (!clientId || clientId.length > 64) {
            await connection.rollback();
            inTransaction = false;
            return NextResponse.json({ error: "Deleted task reference is invalid." }, { status: 400 });
          }
          await connection.execute(
            "DELETE FROM company_tasks WHERE company_id = ? AND client_id = ?",
            [principal.id, clientId]
          );
          continue;
        }
        if (
          !clientId ||
          clientId.length > 64 ||
          !task.title?.trim() ||
          task.title.length > 255 ||
          !validPriorities.has(task.priority) ||
          !Array.isArray(task.assignedUserIds) ||
          task.assignedUserIds.length === 0 ||
          task.assignedUserIds.length > 100
        ) {
          await connection.rollback();
          inTransaction = false;
          return NextResponse.json(
            { error: "Company tasks need a title, valid details, and at least one assignee." },
            { status: 400 }
          );
        }
        const assignedIds = [...new Set(task.assignedUserIds.map(String))];
        if (assignedIds.some((id) => !/^\d+$/.test(id))) {
          await connection.rollback();
          inTransaction = false;
          return NextResponse.json({ error: "An assigned user is invalid." }, { status: 400 });
        }
        const placeholders = assignedIds.map(() => "?").join(", ");
        const [members] = await connection.execute<RowDataPacket[]>(
          `SELECT id FROM users WHERE company_id = ? AND id IN (${placeholders})`,
          [principal.id, ...assignedIds]
        );
        if (members.length !== assignedIds.length) {
          await connection.rollback();
          inTransaction = false;
          return NextResponse.json({ error: "Assign tasks only to users in your company." }, { status: 400 });
        }
        await connection.execute(
          `INSERT INTO company_tasks
             (company_id, client_id, title, description, priority, task_date, start_time, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE title = VALUES(title), description = VALUES(description),
             priority = VALUES(priority), task_date = VALUES(task_date),
             start_time = VALUES(start_time)`,
          [
            principal.id,
            clientId,
            task.title.trim(),
            task.description ?? "",
            task.priority,
            taskDate(task),
            task.startTime,
            clientTimestamp(task.created_at),
          ]
        );
        const [taskRows] = await connection.execute<RowDataPacket[]>(
          "SELECT id FROM company_tasks WHERE company_id = ? AND client_id = ? LIMIT 1",
          [principal.id, clientId]
        );
        const taskId = taskRows[0].id;
        const placeholdersToKeep = assignedIds.map(() => "?").join(", ");
        await connection.execute(
          `DELETE FROM task_assignments
            WHERE task_id = ? AND company_id = ? AND user_id NOT IN (${placeholdersToKeep})`,
          [taskId, principal.id, ...assignedIds]
        );
        for (const userId of assignedIds) {
          await connection.execute(
            "INSERT IGNORE INTO task_assignments (task_id, company_id, user_id, status, assigned_at) VALUES (?, ?, ?, 'pending', ?)",
            [
              taskId,
              principal.id,
              userId,
              clientTimestamp(task.assignments?.find((assignment) => String(assignment.userId) === userId)?.assigned_at),
            ]
          );
        }
        for (const message of Array.isArray(task.companyMessages) ? task.companyMessages : []) {
          if (!message || typeof message !== "object") continue;
          const messageId = String(message.id ?? "");
          const text = typeof message.message === "string" ? message.message.trim() : "";
          if (!messageId || messageId.length > 64 || !text || text.length > 10000) continue;
          await connection.execute(
            `INSERT IGNORE INTO company_task_messages
                (task_id, company_id, client_message_id, message, created_at)
              VALUES (?, ?, ?, ?, ?)`,
            [taskId, principal.id, messageId, text, clientTimestamp(message.created_at)]
          );
        }
      }
    } else {
      for (const task of tasks) {
        if (task.kind === "company") {
          if (task._deleted) {
            await connection.rollback();
            inTransaction = false;
            return NextResponse.json({ error: "Only the company can delete assigned tasks." }, { status: 403 });
          }
          if (!task.assignmentId || !validStatuses.has(task.status)) {
            await connection.rollback();
            inTransaction = false;
            return NextResponse.json({ error: "Company task update is invalid." }, { status: 400 });
          }
          const [ownedAssignments] = await connection.execute<RowDataPacket[]>(
            "SELECT id, company_id FROM task_assignments WHERE id = ? AND user_id = ? LIMIT 1",
            [task.assignmentId, principal.id]
          );
          if (!ownedAssignments.length) {
            await connection.rollback();
            inTransaction = false;
            return NextResponse.json({ error: "You can only update tasks assigned to you." }, { status: 403 });
          }
          await connection.execute(
            "UPDATE task_assignments SET status = ? WHERE id = ? AND user_id = ?",
            [task.status, task.assignmentId, principal.id]
          );
          for (const update of Array.isArray(task.statusUpdates) ? task.statusUpdates : []) {
            if (!update || typeof update !== "object") continue;
            if (!validStatuses.has(update.status)) continue;
            const updateId = String(update.id ?? `${task.id}:${update.created_at}`);
            const message = typeof update.message === "string" ? update.message.trim() : "";
            if (updateId.length > 64 || message.length > 10000) continue;
            await connection.execute(
              `INSERT IGNORE INTO task_status_updates
                  (assignment_id, company_id, changed_by_user_id, client_update_id, status, message, created_at)
                SELECT a.id, a.company_id, ?, ?, ?, ?, ?
                 FROM task_assignments a
                WHERE a.id = ? AND a.user_id = ?`,
              [
                principal.id,
                updateId,
                update.status,
                message || null,
                clientTimestamp(update.created_at),
                task.assignmentId,
                principal.id,
              ]
            );
          }
        } else {
          const clientId = String(task.id ?? "");
          if (task._deleted) {
            if (!clientId || clientId.length > 64) {
              await connection.rollback();
              inTransaction = false;
              return NextResponse.json({ error: "Deleted task reference is invalid." }, { status: 400 });
            }
            await connection.execute(
              "DELETE FROM user_tasks WHERE user_id = ? AND client_id = ?",
              [principal.id, clientId]
            );
            continue;
          }
          if (
            !clientId ||
            clientId.length > 64 ||
            !task.title?.trim() ||
            task.title.length > 255 ||
            !validPriorities.has(task.priority) ||
            !validStatuses.has(task.status)
          ) {
            await connection.rollback();
            inTransaction = false;
            return NextResponse.json({ error: "Personal task details are invalid." }, { status: 400 });
          }
          await connection.execute(
            `INSERT INTO user_tasks
               (user_id, client_id, title, description, priority, status, task_date, start_time, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE title = VALUES(title), description = VALUES(description),
               priority = VALUES(priority), status = VALUES(status),
               task_date = VALUES(task_date), start_time = VALUES(start_time)`,
            [
              principal.id,
              clientId,
              task.title.trim(),
              task.description ?? "",
              task.priority,
              task.status,
              taskDate(task),
              task.startTime,
              clientTimestamp(task.created_at),
            ]
          );
          const [taskRows] = await connection.execute<RowDataPacket[]>(
            "SELECT id FROM user_tasks WHERE user_id = ? AND client_id = ? LIMIT 1",
            [principal.id, clientId]
          );
          for (const update of Array.isArray(task.statusUpdates) ? task.statusUpdates : []) {
            if (!update || typeof update !== "object") continue;
            const updateId = String(update.id ?? "");
            const message = typeof update.message === "string" ? update.message.trim() : "";
            if (
              !validStatuses.has(update.status) ||
              !updateId ||
              updateId.length > 64 ||
              message.length > 10000
            ) continue;
            await connection.execute(
              `INSERT IGNORE INTO user_task_status_updates
                 (task_id, user_id, client_update_id, status, message, created_at)
               VALUES (?, ?, ?, ?, ?, ?)`,
              [
                taskRows[0].id,
                principal.id,
                updateId,
                update.status,
                message || null,
                clientTimestamp(update.created_at),
              ]
            );
          }
        }
      }
    }

    await connection.commit();
    inTransaction = false;
    return NextResponse.json({ synced: true });
  } catch (error) {
    if (inTransaction && connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        logAuthError("task-sync-rollback", rollbackError);
      }
    }
    const invalidTimestamp =
      error instanceof Error && error.message === "Invalid client timestamp.";
    if (!invalidTimestamp) logAuthError("task-sync-write", error);
    return NextResponse.json(
      {
        error: invalidTimestamp
          ? "A task timestamp is invalid. Your local changes are still saved."
          : "We couldn’t sync your tasks. Your local changes are still saved.",
      },
      { status: invalidTimestamp ? 400 : 500 }
    );
  } finally {
    connection?.release();
  }
}
