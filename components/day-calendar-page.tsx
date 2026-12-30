"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { holidays } from "@/data/holidays";
import { CALENDAR_YEAR } from "@/data/calendar";
import { getTasks } from "@/lib/tasks";
import { Task } from "@/types/task.type";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { TaskStatusBadge } from "@/components/task-status-badge";
import { Card, CardContent } from "@/components/ui/card";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

const initialDate = (dateParam?: string) => {
  if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
    const [year, month, day] = dateParam.split("-").map(Number);
    const parsed = new Date(year, month - 1, day);
    if (
      year === CALENDAR_YEAR &&
      parsed.getFullYear() === year &&
      parsed.getMonth() === month - 1 &&
      parsed.getDate() === day
    ) {
      return parsed;
    }
  }
  const now = new Date();
  return new Date(CALENDAR_YEAR, now.getMonth(), now.getDate());
};

type DayCalendarPageProps = {
  initialDateParam?: string;
};

export default function DayCalendarPage({
  initialDateParam,
}: DayCalendarPageProps) {
  const router = useRouter();
  const [date, setDate] = useState(() => initialDate(initialDateParam));
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const dateHolidays = useMemo(
    () =>
      holidays.filter(
        (holiday) =>
          holiday.month === date.getMonth() + 1 && holiday.date === date.getDate()
      ),
    [date]
  );
  const dateTasks = tasks
    .filter(
      (task) =>
        task.year === date.getFullYear() &&
        task.month === date.getMonth() + 1 &&
        task.day === date.getDate()
    )
    .sort(
      (a, b) =>
        Number(a.status === "done") - Number(b.status === "done") ||
        b.startTime.localeCompare(a.startTime)
    );
  const atStart = date.getMonth() === 0 && date.getDate() === 1;
  const atEnd = date.getMonth() === 11 && date.getDate() === 31;
  const dateString = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

  useEffect(() => {
    let active = true;
    getTasks()
      .then((savedTasks) => {
        if (active) setTasks(savedTasks);
      })
      .catch((error) => {
        console.error("Failed to load saved tasks:", error);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [date]);

  const moveDate = (days: number) => {
    setLoading(true);
    setDate((current) => new Date(current.getFullYear(), current.getMonth(), current.getDate() + days));
  };

  return (
    <main className="mx-auto min-h-[80vh] w-full max-w-4xl px-4 pb-16">
      <header className="relative mx-auto mb-12 max-w-xl text-center">
        <div className="mb-2 text-sm font-medium text-muted-foreground">
          {date.toLocaleDateString("en-LK", { weekday: "long" })}
        </div>
        <div className="flex items-center justify-between gap-2">
          <Button
            aria-label="Previous day"
            variant="ghost"
            size="icon-lg"
            disabled={atStart}
            onClick={() => moveDate(-1)}
          >
            <ChevronLeft />
          </Button>
          <div aria-live="polite">
            <div className="font-serif text-[clamp(8rem,36vw,15rem)] font-medium leading-[0.78] tracking-[-0.08em] tabular-nums text-primary">
              {date.getDate()}
            </div>
            <h1 className="mt-12 text-lg font-semibold">
              {date.toLocaleDateString("en-LK", { month: "long", year: "numeric" })}
            </h1>
          </div>
          <Button
            aria-label="Next day"
            variant="ghost"
            size="icon-lg"
            disabled={atEnd}
            onClick={() => moveDate(1)}
          >
            <ChevronRight />
          </Button>
        </div>
      </header>

      <section aria-labelledby="tasks-heading" className="mb-14">
        <div className="mb-4 flex items-center justify-between border-b pb-3">
          <div>
            <h2 id="tasks-heading" className="text-2xl font-bold">
              Tasks
            </h2>
            <p className="text-sm text-muted-foreground">
              {date.toLocaleDateString("en-LK", { weekday: "long", month: "long", day: "numeric" })}
            </p>
          </div>
          {dateTasks.length > 0 && (
            <Button onClick={() => router.push(`/task/new?date=${dateString}`)}>
              <Plus /> Add task
            </Button>
          )}
        </div>

        {loading ? (
          <p className="py-8 text-center text-muted-foreground">Loading tasks…</p>
        ) : dateTasks.length ? (
          <ul className="divide-y">
            {dateTasks.map((task) => (
              <li key={task.id} className="relative">
                <Link href={`/task/${task.id}`} className={`flex items-center gap-4 border-2 rounded-lg py-4 px-3 ${task.kind === "company" ? "border-primary/50 bg-primary/5 mt-1" : "border-transparent"}`}>
                <span
                  aria-hidden="true"
                  className={`size-4 shrink-0 rounded-full absolute -top-1 -left-1 ${
                    task.status === "done"
                      ? "hidden"
                      : task.priority === "high"
                        ? "bg-destructive"
                        : task.priority === "medium"
                          ? "bg-secondary-foreground"
                          : "bg-primary"
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <h3 className={`font-semibold ${task.status === "done" ? "line-through text-muted-foreground" : ""}`}>
                    {task.title}
                  </h3>
                  {task.kind === "company" && (
                    <p className="mt-1 text-xs font-bold uppercase tracking-wide text-primary">
                      Company assigned{task.assignments?.length ? ` · ${task.assignments.map((assignment) => assignment.userName).join(", ")}` : ""}
                    </p>
                  )}
                  {task.description && (
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                      {task.description}
                    </p>
                  )}
                  <p className="mt-1 text-sm text-muted-foreground">
                    {task.startTime.slice(0, 5)}
                  </p>
                </div>
                <TaskStatusBadge status={task.status} />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="py-10 text-center">
            <p className="text-muted-foreground">Nothing planned for this day.</p>
            <Button className="mt-4" onClick={() => router.push(`/task/new?date=${dateString}`)}>
              <Plus /> Add your first task
            </Button>
          </div>
        )}
      </section>

      {dateHolidays.length > 0 && (
        <section aria-labelledby="holidays-heading" className="space-y-4">
          <div>
            <h2 id="holidays-heading" className="text-2xl font-bold">Holidays</h2>
            <p className="text-sm text-muted-foreground">
              Holidays on {date.toLocaleDateString("en-LK", { weekday: "long", month: "long", day: "numeric" })}
            </p>
          </div>
          {dateHolidays.map((holiday) => (
            <Card
              key={`${holiday.month}-${holiday.date}-${holiday.name}`}
              className="border-l-4 border-l-primary bg-primary/5 py-0"
            >
              <CardContent className="space-y-2 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">{holiday.name}</h3>
                  <span className="text-sm text-muted-foreground">{holiday.day}, {holiday.date}</span>
                </div>
                <p className="text-sm text-muted-foreground">{holiday.description}</p>
                <div className="flex flex-wrap gap-2">
                  {holiday.publicHoliday && <Badge>Public</Badge>}
                  {holiday.bankHoliday && <Badge variant="secondary">Bank</Badge>}
                  {holiday.mercantileHoliday && <Badge variant="outline">Mercantile</Badge>}
                </div>
              </CardContent>
            </Card>
          ))}
        </section>
      )}
    </main>
  );
}
