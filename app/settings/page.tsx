"use client";

import ThemeTrigger from "@/components/theme-trigger";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { LogIn, LogOut, UserPlus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { clearTasks, getTaskSyncStatus, getTasks, hydrateTasksFromServer, syncTasksToServer } from "@/lib/tasks";

type SessionAccount = {
  email: string;
  name: string;
  type: "user" | "company";
  companyCode?: string | null;
  companyId?: number | null;
  companyName?: string | null;
};

type SessionState = "checking" | "signed-in" | "signed-out" | "error";
type TaskSyncState = "checking" | "syncing" | "synced" | "pending" | "offline" | "error" | "signed-out";

export default function SettingsPage() {
  const [sessionState, setSessionState] = useState<SessionState>("checking");
  const [account, setAccount] = useState<SessionAccount | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [companyCode, setCompanyCode] = useState("");
  const [joiningCompany, setJoiningCompany] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leavingCompany, setLeavingCompany] = useState(false);
  const [syncState, setSyncState] = useState<TaskSyncState>("checking");
  const [pendingTasks, setPendingTasks] = useState(0);

  useEffect(() => {
    fetch("/api/auth/session", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Session lookup failed (${response.status})`);
        return response.json();
      })
      .then((result) => {
        if (result.authenticated) {
          setAccount(result.account);
          setSessionState("signed-in");
          void getTasks().then(refreshSyncStatus).catch(() => setSyncState("error"));
        } else {
          setSessionState("signed-out");
        }
      })
      .catch((error) => {
        if (process.env.NODE_ENV !== "production") {
          console.error("[settings] Could not check session:", error);
        }
        setSessionState("error");
      });
  }, []);

  const refreshSyncStatus = async () => {
    const { pending, online } = await getTaskSyncStatus();
    setPendingTasks(pending);
    setSyncState(!online ? "offline" : pending ? "pending" : "synced");
  };

  useEffect(() => {
    const onSyncState = (event: Event) => {
      const detail = (event as CustomEvent<{ state: TaskSyncState; pending?: number }>).detail;
      setSyncState(detail.state);
      if (detail.pending !== undefined) setPendingTasks(detail.pending);
    };
    window.addEventListener("calendar:task-sync", onSyncState);
    return () => window.removeEventListener("calendar:task-sync", onSyncState);
  }, []);

  const syncNow = async () => {
    setSyncState("syncing");
    try {
      const synced = await syncTasksToServer();
      if (!synced) {
        toast.error("Could not sync tasks. Check your connection and sign-in.");
      } else {
        await refreshSyncStatus();
        toast.success("Tasks are synchronized.");
      }
    } catch (error) {
      setSyncState("error");
      const { pending } = await getTaskSyncStatus();
      setPendingTasks(pending);
      toast.error(error instanceof Error ? error.message : "Could not sync tasks.");
    }
  };

  const logOut = async () => {
    setLoggingOut(true);
    try {
      const synced = await syncTasksToServer();
      if (!synced) {
        toast.error("Your session expired before tasks could be saved. Sign in and try again.");
        return;
      }
      const response = await fetch("/api/auth/logout", { method: "POST" });
      const result = await response.json();
      if (!response.ok) {
        toast.error(result.error ?? "Could not log out. Please try again.");
        return;
      }
      await clearTasks();
      setAccount(null);
      setSessionState("signed-out");
      toast.success("You’re logged out.");
    } catch (error) {
      if (process.env.NODE_ENV !== "production") {
        console.error("[settings] Logout failed:", error);
      }
      toast.error("We couldn’t reach the server. Please try again.");
    } finally {
      setLoggingOut(false);
    }
  };

  const joinCompany = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setJoiningCompany(true);
    try {
      const response = await fetch("/api/company/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: companyCode }),
      });
      const result = await response.json();
      if (!response.ok) {
        toast.error(result.error ?? "Could not join that company.");
        return;
      }
      setAccount((current) =>
        current
          ? { ...current, companyId: result.companyId, companyName: result.companyName }
          : current
      );
      setCompanyCode("");
      toast.success(`You joined ${result.companyName}.`);
    } catch (error) {
      if (process.env.NODE_ENV !== "production") {
        console.error("[settings] Company join failed:", error);
      }
      toast.error("We couldn’t reach the server. Please try again.");
    } finally {
      setJoiningCompany(false);
    }
  };

  const leaveCompany = async () => {
    setLeavingCompany(true);
    try {
      if (!(await syncTasksToServer())) {
        toast.error("Sync your task updates before leaving the company.");
        return;
      }
      const response = await fetch("/api/company/leave", { method: "POST" });
      const result = await response.json();
      if (!response.ok) {
        toast.error(result.error ?? "Could not remove your company.");
        return;
      }
      await hydrateTasksFromServer();
      setAccount((current) => current ? { ...current, companyId: null, companyName: null } : current);
      setLeaveOpen(false);
      toast.success("Company removed from your account.");
    } catch {
      toast.error("Could not remove your company. Please try again.");
    } finally {
      setLeavingCompany(false);
    }
  };

  return (
    <main className="mx-auto min-h-[75vh] w-full max-w-4xl px-4 pb-12">
      <header className="mb-6">
        <h1 className="text-3xl font-bold">Settings</h1>
        <p className="mt-1 text-muted-foreground">Personalize your calendar</p>
      </header>
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Account</CardTitle>
          <CardDescription>
            {sessionState === "signed-in"
              ? "You’re signed in."
              : "Sign in or create a user or company account."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {sessionState === "checking" && (
            <p className="text-sm text-muted-foreground">Checking sign-in…</p>
          )}
          {sessionState === "error" && (
            <p role="alert" className="text-sm text-destructive">
              Could not check your sign-in status. Refresh this page to try again.
            </p>
          )}
          {sessionState === "signed-out" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Button asChild>
                <Link href="/login"><LogIn /> Log in</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/register"><UserPlus /> Sign up</Link>
              </Button>
            </div>
          )}
          {sessionState === "signed-in" && account && (
            <div className="flex flex-col gap-4">
              <div>
                <p className="font-medium">{account.name}</p>
                <p className="text-sm text-muted-foreground">{account.email}</p>
                <p className="mt-1 text-xs capitalize text-muted-foreground">
                  {account.type} account
                </p>
              </div>
              <div className="rounded-lg border p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">Task synchronization</p>
                    <p className="mt-1 text-sm text-muted-foreground" role="status" aria-live="polite">
                      {syncState === "checking" && "Checking task sync…"}
                      {syncState === "syncing" && "Syncing local tasks with the database…"}
                      {syncState === "synced" && "All tasks are synchronized."}
                      {syncState === "pending" && `${pendingTasks} task${pendingTasks === 1 ? "" : "s"} waiting to sync.`}
                      {syncState === "offline" && `${pendingTasks} task${pendingTasks === 1 ? "" : "s"} waiting; you’re offline.`}
                      {syncState === "error" && `${pendingTasks} task${pendingTasks === 1 ? "" : "s"} waiting; sync failed.`}
                      {syncState === "signed-out" && "Sign in to synchronize your tasks."}
                    </p>
                  </div>
                  <Button type="button" variant="outline" onClick={syncNow} disabled={syncState === "syncing"}>
                    {syncState === "syncing" ? "Syncing…" : "Sync now"}
                  </Button>
                </div>
              </div>
              {account.type === "company" && account.companyCode && (
                <div className="rounded-lg border bg-muted/40 p-4">
                  <p className="text-sm font-medium">Company join code</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Share this code with users so they can join your company.
                  </p>
                  <p className="mt-3 font-mono text-lg font-semibold tracking-[0.2em]">
                    {account.companyCode}
                  </p>
                </div>
              )}
              {account.type === "user" && account.companyId ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-muted-foreground">
                    Company: <span className="font-medium text-foreground">{account.companyName}</span>
                  </p>
                  <Button type="button" variant="outline" onClick={() => setLeaveOpen(true)}>
                    Remove company
                  </Button>
                </div>
              ) : account.type === "user" ? (
                <form onSubmit={joinCompany} className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="flex-1 space-y-2">
                    <Label htmlFor="join-company-code">Add company code</Label>
                    <Input
                      id="join-company-code"
                      value={companyCode}
                      onChange={(event) =>
                        setCompanyCode(event.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 6))
                      }
                      autoComplete="off"
                      maxLength={6}
                      minLength={6}
                      pattern="[A-Za-z]{6}"
                      placeholder="Six-letter code"
                      required
                    />
                  </div>
                  <Button type="submit" disabled={joiningCompany || companyCode.length !== 6}>
                    {joiningCompany ? "Joining…" : "Join company"}
                  </Button>
                </form>
              ) : null}
            </div>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
          <CardDescription>Choose the theme for this device.</CardDescription>
        </CardHeader>
        <CardContent>
          <ThemeTrigger />
        </CardContent>
      </Card>
      {sessionState === "signed-in" && (
        <Button
          variant="outline"
          className="mt-6 w-full"
          onClick={logOut}
          disabled={loggingOut}
        >
          <LogOut />
          {loggingOut ? "Logging out…" : "Log out"}
        </Button>
      )}
      <Dialog open={leaveOpen} onOpenChange={setLeaveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove this company?</DialogTitle>
            <DialogDescription>
              You’ll be unassigned from its tasks and won’t receive new company tasks. Your personal tasks will remain.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLeaveOpen(false)} disabled={leavingCompany}>
              Keep company
            </Button>
            <Button variant="destructive" onClick={leaveCompany} disabled={leavingCompany}>
              {leavingCompany ? "Removing…" : "Remove company"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
