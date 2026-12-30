"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TaskStatusBadge } from "@/components/task-status-badge";
import { getTasks } from "@/lib/tasks";
import { Task } from "@/types/task.type";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";

type AccountType = "user" | "company";

export default function TasksPage() {
  const router = useRouter();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [accountType, setAccountType] = useState<AccountType | null>(null);

  useEffect(() => {
    fetch("/api/auth/session", { cache: "no-store" })
      .then((response) => response.json())
      .then((result) => setAccountType(result.account?.type ?? null))
      .catch(() => setAccountType(null));
    getTasks()
      .then((savedTasks) =>
        setTasks(
          savedTasks.sort(
            (a, b) =>
              Number(a.status === "done") - Number(b.status === "done") ||
              b.year - a.year ||
              b.month - a.month ||
              b.day - a.day ||
              b.startTime.localeCompare(a.startTime)
          )
        )
      )
      .catch((error) => console.error("Failed to load saved tasks:", error))
      .finally(() => setLoading(false));
  }, []);

  return (
    <main className="mx-auto min-h-[75vh] w-full max-w-4xl px-4 pb-12">
      <header className="mb-6 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Task list</h1>
          <p className="mt-1 text-muted-foreground">All your planned tasks</p>
        </div>
        <Button onClick={() => router.push("/task/new")}>
          <Plus /> Add task
        </Button>
      </header>

      {loading ? (
        <p className="py-12 text-center text-muted-foreground">Loading tasks…</p>
      ) : tasks.length ? (
        <ul className="flex flex-col gap-3">
          {tasks.map((task) => (
            <li key={task.id}>
              <Link href={`/task/${task.id}`} className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Card className={`transition-colors hover:bg-accent/40 ${task.kind === "company" ? "border border-primary/50" : ""}`}>
                <CardHeader className="flex-row items-center justify-between gap-4">
                  <div className="min-w-0">
                    <CardTitle className={`truncate text-base ${task.status === "done" ? "text-muted-foreground line-through" : ""}`}>{task.title}</CardTitle>
                    {task.kind === "company" && (
                      accountType === "company" ? (
                        <div className="mt-2 space-y-2">
                          <p className="text-xs font-semibold text-primary">
                            Team task · {task.assignments?.length ?? 0} assigned
                          </p>
                          <ul className="flex flex-wrap gap-2">
                            {task.assignments?.map((assignment) => (
                              <li key={assignment.id} className="flex items-center capitalize gap-2 rounded-md bg-secondary px-2 py-1 text-xs text-secondary-foreground">
                                <span>{assignment.userName}</span>
                                <TaskStatusBadge status={assignment.status} />
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : (
                        <p className="mt-1 text-xs font-semibold text-primary">
                          Assigned by {task.companyName || "your company"}
                        </p>
                      )
                    )}
                    <p className="mt-2 text-sm text-muted-foreground">
                      {new Date(task.year, task.month - 1, task.day).toLocaleDateString(
                        "en-LK",
                        { weekday: "short", month: "short", day: "numeric", year: "numeric" }
                      )}{" "}
                      at {task.startTime.slice(0, 5)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <TaskStatusBadge status={task.status} />
                  </div>
                </CardHeader>
                  {task.description && (
                    <CardContent className="pt-0 text-sm text-muted-foreground">
                      {task.description}
                    </CardContent>
                  )}
                  {task.kind === "company" && accountType !== "company" && task.companyMessages?.at(-1) && (
                    <CardContent className="border-t pt-3 text-sm">
                      <p className="font-medium text-primary">
                        Latest company message
                      </p>
                      <p className="mt-1 line-clamp-2 text-muted-foreground">
                        {task.companyMessages.at(-1)?.message}
                      </p>
                    </CardContent>
                  )}
              </Card>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
            <p className="text-muted-foreground">No tasks yet. Add one to get started.</p>
            <Button onClick={() => router.push("/task/new")}>
              <Plus /> Add your first task
            </Button>
          </CardContent>
        </Card>
      )}
    </main>
  );
}
