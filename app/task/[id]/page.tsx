"use client";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import LoadingIcon from "@/components/loading-icon";
import { getTasks, saveTasks } from "@/lib/tasks";
import { Task } from "@/types/task.type";
import { TaskStatusBadge } from "@/components/task-status-badge";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CalendarCheckIcon, User2Icon, Users } from "lucide-react";

const statusLabels: Record<Task["status"], string> = {
  pending: "Pending",
  in_progress: "In progress",
  shift: "Shifted",
  done: "Done",
};

export default function TaskDetailPage() {
  const { id } = useParams<{ id: string }>();
  const taskId = decodeURIComponent(id);
  const router = useRouter();
  const [task, setTask] = useState<Task | null>(null);
  const [status, setStatus] = useState<Task["status"]>("pending");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [accountType, setAccountType] = useState<"user" | "company" | null>(
    null,
  );

  useEffect(() => {
    fetch("/api/auth/session", { cache: "no-store" })
      .then((response) => response.json())
      .then((result) => setAccountType(result.account?.type ?? null))
      .catch(() => setAccountType(null));
    getTasks()
      .then((tasks) => {
        const found = tasks.find((item) => String(item.id) === taskId);
        if (!found) {
          toast.error("Task not found.");
          return;
        }
        setTask(found);
        setStatus(found.status);
        setMessage("");
      })
      .catch(() => toast.error("Could not load this task."))
      .finally(() => setLoading(false));
  }, [taskId]);

  const saveStatus = async () => {
    if (!task?.id) return;
    setSaving(true);
    try {
      const tasks = await getTasks();
      const now = new Date().toISOString();
      const updated =
        task.kind === "company" && accountType === "company"
          ? {
              ...task,
              companyMessages: message.trim()
                ? [
                    ...(task.companyMessages ?? []),
                    {
                      id: crypto.randomUUID(),
                      message: message.trim(),
                      created_at: now,
                    },
                  ]
                : task.companyMessages,
            }
          : {
              ...task,
              status,
              statusUpdates: [
                ...(task.statusUpdates ?? []),
                {
                  id: crypto.randomUUID(),
                  status,
                  message: message.trim() || undefined,
                  created_at: now,
                },
              ],
              assignments: task.assignments?.map((assignment) => ({
                ...assignment,
                status,
                statusUpdates: [
                  ...assignment.statusUpdates,
                  {
                    id: crypto.randomUUID(),
                    status,
                    message: message.trim() || undefined,
                    created_at: now,
                  },
                ],
              })),
            };
      await saveTasks(
        tasks.map((item) => (item.id === task.id ? updated : item)),
      );
      setTask(updated);
      setMessage("");
      toast.success("Status updated.");
    } catch {
      toast.error("Could not update the task status.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingIcon />;
  if (!task) {
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-8">
        <Card>
          <CardContent className="py-8 text-center">
            This task could not be found.
          </CardContent>
        </Card>
      </main>
    );
  }

  const companyTask = task.kind === "company";
  const visibleAssignments = task.assignments?.length
    ? task.assignments
    : accountType === "user"
      ? [
          {
            id: task.assignmentId ?? "self",
            userId: "self",
            userName: "You",
            status: task.status,
            statusUpdates: task.statusUpdates ?? [],
          },
        ]
      : (task.assignedUserIds ?? []).map((userId) => ({
          id: `local:${userId}`,
          userId,
          userName: "Assigned user",
          status: "pending" as const,
          statusUpdates: [],
        }));

  return (
    <main className="mx-auto min-h-[85vh] w-full max-w-4xl px-4 pb-16">
      <Card className="gap-0 overflow-hidden py-0">
        <CardHeader
          className={`border-b px-6 py-4 sm:px-8 ${companyTask ? "border-b-2 border-b-primary bg-primary/10" : ""}`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="text-2xl font-bold">{task.title}</CardTitle>
              <CardDescription className="mt-2 flex items-center gap-1">
                <CalendarCheckIcon className="inline h-4 w-4" />
                {new Date(
                  task.year,
                  task.month - 1,
                  task.day,
                ).toLocaleDateString("en-LK", {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                })}
                {" · "}
                {task.startTime.slice(0, 5)}
              </CardDescription>
            </div>
            <TaskStatusBadge status={task.status} />
          </div>
          {companyTask && (
            <div className="rounded-lg text-sm">
              <p className="mt-3 flex items-center gap-1 capitalize">
                <Users className="inline h-4 w-4" />
                {accountType === "user"
                  ? "You"
                  : visibleAssignments
                      .map((assignment) => assignment.userName)
                      .join(", ") ||
                    (accountType ? "No users assigned" : "Loading assignees…")}
              </p>
            </div>
          )}
        </CardHeader>
        <CardContent className="space-y-6 px-6 py-6 sm:px-8 sm:py-8">
          {task.description && (
            <p className="whitespace-pre-wrap text-sm leading-6">
              {task.description}
            </p>
          )}

          <div className="flex items-center justify-between border-y py-4 text-sm">
            <span className="text-muted-foreground">Priority</span>
            <span className="font-medium capitalize">{task.priority}</span>
          </div>

          {companyTask && task.companyMessages?.length ? (
            <section
              className="space-y-3"
              aria-labelledby="company-messages-heading"
            >
              <h2
                id="company-messages-heading"
                className="text-lg font-semibold"
              >
                Company messages
              </h2>
              <ol className="space-y-3">
                {[...task.companyMessages].reverse().map((item) => (
                  <li
                    key={item.id}
                    className="rounded-lg border bg-yellow-500/10 p-4 border-yellow-500/50 first:bg-yellow-500/20"
                  >
                    <div className="flex flex-wrap justify-between gap-2">
                      <span className="text-sm font-medium">
                        {item.authorName ?? task.companyName ?? "Company"}
                      </span>
                      <time className="text-xs text-muted-foreground">
                        {new Date(item.created_at).toLocaleString()}
                      </time>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm">
                      {item.message}
                    </p>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
          {(!companyTask || accountType !== "company") &&
          task.statusUpdates?.length ? (
            <section
              className="space-y-3"
              aria-labelledby="status-history-heading"
            >
              <h2 id="status-history-heading" className="text-lg font-semibold">
                Your status updates
              </h2>
              <ol className="space-y-3">
                {[...task.statusUpdates].reverse().map((update, index) => (
                  <li
                    key={`${update.id ?? update.created_at}-${index}`}
                    className="rounded-lg border border-primary/50 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <TaskStatusBadge status={update.status} />
                      <time className="text-xs text-muted-foreground">
                        {new Date(update.created_at).toLocaleString()}
                      </time>
                    </div>
                    {update.message && (
                      <p className="mt-2 whitespace-pre-wrap text-sm">
                        {update.message}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          {companyTask && accountType === "company" && (
            <section className="space-y-4" aria-labelledby="updates-heading">
              <div>
                <h2 id="updates-heading" className="text-lg font-semibold">
                  Status and messages
                </h2>
                <p className="text-sm text-muted-foreground">
                  Updates from people assigned to this task.
                </p>
              </div>
              {visibleAssignments.length ? (
                visibleAssignments.map((assignment) => (
                  <div key={assignment.id} className="py-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="capitalize flex items-center gap-2">
                        <User2Icon className="w-4 h-4 inline-block" />
                        {assignment.userName}
                      </h3>
                      <TaskStatusBadge status={assignment.status} />
                    </div>
                    {assignment.statusUpdates?.length ? (
                      <ol className="mt-3 space-y-3">
                        {[...(assignment.statusUpdates ?? [])]
                          .reverse()
                          .map((update, index) => (
                            <li
                              key={`${update.created_at}-${index}`}
                              className="rounded-lg border p-4 border-primary/50 first:bg-primary/10"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <TaskStatusBadge status={update.status} />
                                <time className="text-xs text-muted-foreground">
                                  {new Date(update.created_at).toLocaleString()}
                                </time>
                              </div>
                              {update.message && (
                                <p className="mt-3 capitalize whitespace-pre-wrap text-sm">
                                  {update.message}
                                </p>
                              )}
                            </li>
                          ))}
                      </ol>
                    ) : (
                      <p className="mt-3 text-sm text-muted-foreground">
                        No status messages yet.
                      </p>
                    )}
                  </div>
                ))
              ) : (
                <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                  No users assigned yet.
                </p>
              )}
            </section>
          )}
          {(!companyTask || accountType !== "company") && (
            <section className="space-y-4" aria-labelledby="status-heading">
              <h2 id="status-heading" className="text-lg font-semibold">
                Update status
              </h2>
              <div className="space-y-2">
                <Label htmlFor="task-status">Status</Label>
                <Select
                  value={status}
                  onValueChange={(value) => setStatus(value as Task["status"])}
                >
                  <SelectTrigger id="task-status" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(statusLabels).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="status-message">Message (optional)</Label>
                <Textarea
                  id="status-message"
                  placeholder="Add a note about this update"
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  maxLength={10000}
                />
              </div>
              <Button
                onClick={saveStatus}
                disabled={saving || (companyTask && !accountType)}
              >
                {saving ? "Saving…" : "Update status"}
              </Button>
            </section>
          )}
          {companyTask && accountType === "company" && (
            <section
              className="space-y-3 border-t pt-5"
              aria-labelledby="company-message-heading"
            >
              <div>
                <h2
                  id="company-message-heading"
                  className="text-lg font-semibold"
                >
                  Message the team
                </h2>
                <p className="text-sm text-muted-foreground">
                  This note appears on assigned users’ tasks.
                </p>
              </div>
              <Textarea
                id="company-message"
                aria-label="Company message"
                placeholder="Share an update with the team"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                maxLength={10000}
              />
              <Button onClick={saveStatus} disabled={saving || !message.trim()}>
                {saving ? "Sending…" : "Send message"}
              </Button>
            </section>
          )}

          {(!companyTask || accountType === "company") && (
            <div className="border-t pt-5">
              <Button
                variant="outline"
                onClick={() => router.push(`/task/edit/${task.id}`)}
              >
                Edit task
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
