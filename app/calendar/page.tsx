"use client";

import { Calendar } from "@/components/ui/calendar";
import { holidays } from "@/data/holidays";
import { getTasks } from "@/lib/tasks";
import { Task } from "@/types/task.type";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BellDot, CalendarDays } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

export default function FullCalendarPage() {
  const router = useRouter();
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [tasks, setTasks] = useState<Task[]>([]);

  useEffect(() => {
    getTasks()
      .then(setTasks)
      .catch((error) => console.error("Failed to load saved tasks:", error));
  }, []);

  const holidayDates = useMemo(
    () =>
      holidays.filter(
        (holiday) =>
          holiday.year === month.getFullYear() &&
          holiday.month === month.getMonth() + 1,
      ),
    [month]
  );
  const pendingTasks = useMemo(
    () =>
      tasks.filter(
        (task) =>
          task.year === month.getFullYear() &&
          task.month === month.getMonth() + 1 &&
          task.status !== "done" &&
          task.status !== "shift"
      ),
    [month, tasks]
  );

  return (
    <main className="mx-auto min-h-[80vh] w-full max-w-4xl px-4 pb-24">
      <header className="mb-6 flex w-full flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold sm:text-4xl">Calendar</h1>
          <p className="mt-1 text-muted-foreground">
            {month.toLocaleDateString("en-LK", {
              month: "long",
              year: "numeric",
            })}
          </p>
        </div>
        <p className="text-sm text-muted-foreground">
          Select a date to see its tasks
        </p>
      </header>

      <div className="w-full">
        <Calendar
          mode="single"
          month={month}
          onMonthChange={setMonth}
          showOutsideDays={false}
          className="w-full rounded-xl border bg-card p-2 [--cell-size:clamp(2.25rem,9vw,6.5rem)] sm:p-4"
          onSelect={(date) => {
            if (!date) return;
            const selectedDate = [
              date.getFullYear(),
              String(date.getMonth() + 1).padStart(2, "0"),
              String(date.getDate()).padStart(2, "0"),
            ].join("-");
            router.push(`/?date=${selectedDate}`);
          }}
          modifiers={{
            publicHoliday: (date) =>
              holidays.some(
                (holiday) =>
                  holiday.publicHoliday &&
                  holiday.year === date.getFullYear() &&
                  holiday.date === date.getDate() &&
                  holiday.month === date.getMonth() + 1
              ),
            bankHoliday: (date) =>
              holidays.some(
                (holiday) =>
                  holiday.bankHoliday &&
                  holiday.year === date.getFullYear() &&
                  holiday.date === date.getDate() &&
                  holiday.month === date.getMonth() + 1
              ),
            mercantileHoliday: (date) =>
              holidays.some(
                (holiday) =>
                  holiday.mercantileHoliday &&
                  holiday.year === date.getFullYear() &&
                  holiday.date === date.getDate() &&
                  holiday.month === date.getMonth() + 1
              ),
            reminderDate: (date) =>
              tasks.some(
                (task) =>
                  task.year === date.getFullYear() &&
                  task.month === date.getMonth() + 1 &&
                  task.day === date.getDate() &&
                  task.status !== "done" &&
                  task.status !== "shift"
              ),
          }}
        />
      </div>

      <section className="mt-6 flex w-full flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
        <span className="flex items-center gap-2">
          <span className="size-2 rounded-full bg-primary" /> Public holiday
        </span>
        <span className="flex items-center gap-2">
          <span className="size-2 rounded-full bg-secondary-foreground" /> Bank holiday
        </span>
        <span className="flex items-center gap-2">
          <span className="size-2 bg-muted-foreground" /> Mercantile holiday
        </span>
        <span className="flex items-center gap-2">
          <BellDot className="size-4 text-primary" /> Pending task
        </span>
      </section>

      <section aria-label="Monthly summary" className="mt-6 grid grid-cols-2 gap-3 sm:gap-4">
        <Card className="border-border bg-card py-0">
          <CardContent className="flex items-center gap-3 p-4 sm:p-5">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground">
              <CalendarDays className="size-5" />
            </span>
            <div>
              <p className="text-2xl font-semibold tabular-nums">{holidayDates.length}</p>
              <p className="text-xs text-muted-foreground sm:text-sm">Holidays this month</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-primary/50 bg-primary/10 py-0">
          <CardContent className="flex items-center gap-3 p-4 sm:p-5">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
              <BellDot className="size-5" />
            </span>
            <div>
              <p className="text-2xl font-semibold tabular-nums">{pendingTasks.length}</p>
              <p className="text-xs text-muted-foreground sm:text-sm">Pending tasks this month</p>
            </div>
          </CardContent>
        </Card>
      </section>

      <section aria-labelledby="month-holidays-heading" className="mt-8">
        <div className="mb-4">
          <h2 id="month-holidays-heading" className="text-xl font-semibold">
            Holidays this month
          </h2>
          <p className="text-sm text-muted-foreground">
            Holiday names and types for {month.toLocaleDateString("en-LK", { month: "long" })}
          </p>
        </div>
        {holidayDates.length ? (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {holidayDates.map((holiday) => (
              <li key={`${holiday.month}-${holiday.date}-${holiday.name}`}>
                <Card className="h-full py-0">
                  <CardContent className="flex h-full flex-col gap-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-semibold">{holiday.name}</h3>
                      <span className="shrink-0 rounded-md bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
                        {holiday.day}, {holiday.date}
                      </span>
                    </div>
                    <p className="text-sm text-muted-foreground">{holiday.description}</p>
                    <div className="mt-auto flex flex-wrap gap-2">
                      {holiday.publicHoliday && <Badge>Public</Badge>}
                      {holiday.bankHoliday && <Badge variant="secondary">Bank</Badge>}
                      {holiday.mercantileHoliday && <Badge variant="outline">Mercantile</Badge>}
                    </div>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">
            No holidays this month.
          </p>
        )}
      </section>
    </main>
  );
}
