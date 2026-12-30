"use client";
import * as z from "zod";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { TimePicker } from "@/components/ui/time-picker";
import { CalendarDays, ChevronDownIcon } from "lucide-react";
import { useState } from "react";
import { useEffect } from "react";
import { toast } from "sonner";
import LoadingIcon from "@/components/loading-icon";
import { useRouter } from "next/navigation";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Task } from "@/types/task.type";
import { CALENDAR_YEAR } from "@/data/calendar";
import { getTasks, saveTasks } from "@/lib/tasks";
import { Checkbox } from "./ui/checkbox";

type Account = { type: "user" | "company" };
type Member = { id: string; name: string };

function getAssignments(
  userIds: string[],
  members: Member[],
  existing: NonNullable<Task["assignments"]> = [],
) {
  return userIds
    .map((userId) => {
      const previous = existing.find(
        (assignment) => String(assignment.userId) === userId,
      );
      const member = members.find((item) => item.id === userId);
      return (
        previous ?? {
          id: `local:${userId}`,
          userId,
          userName: member?.name ?? "Assigned user",
          assigned_at: new Date().toISOString(),
          status: "pending" as const,
          statusUpdates: [],
        }
      );
    })
    .map((assignment) => ({
      ...assignment,
      userName:
        members.find((member) => member.id === String(assignment.userId))
          ?.name ?? assignment.userName,
    }));
}

const TaskSchema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().optional(),
  startTime: z.string().min(1, "Start time is required"),
  priority: z.enum(["low", "medium", "high"]),
  status: z.enum(["pending", "in_progress", "shift", "done"]),
  month: z.number().min(1).max(12),
  day: z.number().min(1).max(31),
  year: z.number().min(1900),
});

type TaskFormProps = {
  initialDateParam?: string;
  taskId?: string;
};

export default function TaskForm({ initialDateParam, taskId }: TaskFormProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(Boolean(taskId));
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [assignedUserIds, setAssignedUserIds] = useState<string[]>([]);
  const currentYear = CALENDAR_YEAR;

  const today = [
    new Date().getDate(),
    new Date().getMonth() + 1,
    currentYear,
    new Date().getDay(),
  ];

  const [open, setOpen] = useState(false);
  const [date, setDate] = useState<Date | undefined>(() => {
    if (initialDateParam && /^\d{4}-\d{2}-\d{2}$/.test(initialDateParam)) {
      const [year, month, day] = initialDateParam.split("-").map(Number);
      const selected = new Date(year, month - 1, day);
      if (
        year === currentYear &&
        selected.getFullYear() === year &&
        selected.getMonth() === month - 1 &&
        selected.getDate() === day
      ) {
        return selected;
      }
    }
    return new Date(currentYear, new Date().getMonth(), new Date().getDate());
  });

  const [taskData, setReminderData] = useState<Task>({
    title: "",
    description: "",
    priority: "low",
    month: date ? date.getMonth() + 1 : today[1],
    day: date ? date.getDate() : today[0],
    year: date ? date.getFullYear() : today[2],
    created_at: "",
    startTime: "",
    status: "pending",
  });

  useEffect(() => {
    fetch("/api/auth/session", { cache: "no-store" })
      .then((response) => response.json())
      .then(async (result) => {
        if (!result.authenticated) return;
        setAccount(result.account);
        if (result.account.type === "company") {
          const response = await fetch("/api/company/members", {
            cache: "no-store",
          });
          if (response.ok) setMembers((await response.json()).users);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!taskId) return;
    getTasks()
      .then((tasks) => {
        const task = tasks.find((item) => String(item.id) === taskId);
        if (!task) {
          toast.error("Task not found.");
          return;
        }
        setReminderData(task);
        setAssignedUserIds((task.assignedUserIds ?? []).map(String));
        setDate(new Date(task.year, task.month - 1, task.day));
      })
      .catch(() => toast.error("Could not load this task."))
      .finally(() => setInitialLoading(false));
  }, [taskId]);

  const setTaskDate = (date: Date) => {
    setReminderData((prev) => ({
      ...prev,
      month: date.getMonth() + 1,
      day: date.getDate(),
      year: date.getFullYear(),
    }));
  };

  const handleSubmit = async () => {
    if (taskData.kind === "company" && account?.type !== "company") {
      toast.error("Only the company that created this task can edit it.");
      return;
    }
    setLoading(true);
    try {
      const result = TaskSchema.safeParse(taskData);

      if (!result.success) {
        const pretty = z.prettifyError(result.error);
        toast.error(`${pretty}`);
        setLoading(false);
        return;
      } else {
        if (account?.type === "company" && assignedUserIds.length === 0) {
          toast.error("Assign this task to at least one company user.");
          setLoading(false);
          return;
        }
        const tasks = await getTasks();
        const kind: NonNullable<Task["kind"]> =
          account?.type === "company" ? "company" : "personal";
        await saveTasks([
          ...(taskId
            ? tasks.map((task) =>
                String(task.id) === taskId
                  ? {
                      ...task,
                      ...result.data,
                      assignedUserIds,
                      ...(account?.type === "company"
                        ? {
                            assignments: getAssignments(
                              assignedUserIds,
                              members,
                              task.assignments,
                            ),
                          }
                        : {}),
                    }
                  : task,
              )
            : [
                ...tasks,
                {
                  ...result.data,
                  id: `${kind}:${crypto.randomUUID()}`,
                  kind,
                  ...(account?.type === "company"
                    ? {
                        assignedUserIds,
                        assignments: getAssignments(assignedUserIds, members),
                      }
                    : {}),
                  created_at: new Date().toISOString(),
                },
              ]),
        ]);
        toast.success(taskId ? "Task updated." : "Task saved successfully!");
        if (taskId) return;
        setReminderData((prev) => ({
          ...prev,
          title: "",
          description: "",
          startTime: "",
          status: "pending",
          priority: "low",
        }));
      }
    } catch (error) {
      toast.error("An unexpected error occurred. Please try again.");
      console.log("Error details:", error);
      setLoading(false);
      return;
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!taskId) return;
    setLoading(true);
    try {
      const tasks = await getTasks();
      const task = tasks.find((item) => String(item.id) === taskId);
      if (task?.kind === "company" && account?.type !== "company") {
        toast.error("Only the company that created this task can delete it.");
        setLoading(false);
        return;
      }
      await saveTasks(tasks.filter((item) => String(item.id) !== taskId));
      toast.success("Task deleted.");
      const dateParam = `${taskData.year}-${String(taskData.month).padStart(2, "0")}-${String(taskData.day).padStart(2, "0")}`;
      router.push(`/?date=${dateParam}`);
    } catch (error) {
      if (process.env.NODE_ENV !== "production") {
        console.error("[task-edit] Could not delete task:", error);
      }
      toast.error("Could not delete this task. Please try again.");
    } finally {
      setLoading(false);
      setDeleteOpen(false);
    }
  };

  if (initialLoading) return <LoadingIcon />;

  return (
    <main className="mx-auto min-h-[85vh] w-full max-w-4xl px-4 pb-16">
      <Card className="gap-0 overflow-visible py-0">
        <CardHeader className="border-b px-6 py-6 sm:px-8">
          <CardTitle className="text-2xl font-bold">
            {taskId ? "Edit task" : "Add a task"}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6 px-6 py-6 sm:px-8 sm:py-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="date">Date</Label>
              <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    id="date"
                    className="w-full justify-between font-normal"
                  >
                    <span className="flex items-center gap-2">
                      <CalendarDays className="text-muted-foreground" />
                      {date
                        ? date.toLocaleDateString("en-LK", {
                            weekday: "long",
                            day: "numeric",
                            month: "long",
                            year: "numeric",
                          })
                        : "Select date"}
                    </span>
                    <ChevronDownIcon className="text-muted-foreground" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  className="w-auto overflow-hidden p-0"
                  align="start"
                >
                  <Calendar
                    mode="single"
                    selected={date}
                    startMonth={new Date(currentYear, 0)}
                    endMonth={new Date(currentYear, 11)}
                    className="p-3 [--cell-size:2.5rem]"
                    onSelect={(selectedDate) => {
                      if (!selectedDate) return;
                      setDate(selectedDate);
                      setTaskDate(selectedDate);
                      setOpen(false);
                    }}
                  />
                </PopoverContent>
              </Popover>
            </div>
            <div className="space-y-2">
              <Label htmlFor="task_start_time-hour">Start time</Label>
              <TimePicker
                id="task_start_time"
                value={taskData.startTime}
                onChange={(startTime) =>
                  setReminderData({ ...taskData, startTime })
                }
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="task_title">Task title</Label>
            <Input
              type="text"
              id="task_title"
              placeholder="What do you need to do?"
              value={taskData.title}
              onChange={(e) =>
                setReminderData({ ...taskData, title: e.target.value })
              }
            />
          </div>
          {account?.type === "company" && (
            <fieldset className="space-y-3 rounded-xl border-2 p-2">
              <legend className="px-1 text-sm font-semibold">
                Assign to users *
              </legend>
              {members.length ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  {members.map((member) => (
                    <label
                      key={member.id}
                      className="flex cursor-pointer capitalize items-center gap-2 rounded-md bg-background p-3 text-sm"
                    >
                      <Checkbox
                        checked={assignedUserIds.includes(member.id)}
                        onCheckedChange={(checked) =>
                          setAssignedUserIds((ids) =>
                            checked
                              ? ids.includes(member.id)
                                ? ids
                                : [...ids, member.id]
                              : ids.filter((id) => id !== member.id),
                          )
                        }
                      />
                      {member.name}
                    </label>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No users have joined your company yet.
                </p>
              )}
            </fieldset>
          )}
          <div className="space-y-2">
            <Label htmlFor="task_description">Description</Label>
            <Textarea
              id="task_description"
              placeholder="Add a few details (optional)"
              value={taskData.description}
              onChange={(e) =>
                setReminderData({ ...taskData, description: e.target.value })
              }
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="task_priority">Priority</Label>
            <Select
              value={taskData.priority}
              onValueChange={(value) =>
                setReminderData({
                  ...taskData,
                  priority: value as Task["priority"],
                })
              }
            >
              <SelectTrigger id="task_priority" className="w-full">
                <SelectValue placeholder="Select a priority" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectLabel>Priority</SelectLabel>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
        <CardFooter
          className={`border-t px-6 py-5 sm:px-8 ${taskId ? "justify-between" : "justify-end"}`}
        >
          {taskId && (
            <Button
              type="button"
              variant="destructive"
              onClick={() => setDeleteOpen(true)}
              disabled={loading}
            >
              Delete task
            </Button>
          )}
          <Button onClick={handleSubmit} disabled={loading}>
            {loading ? "Saving…" : taskId ? "Save changes" : "Save task"}
          </Button>
        </CardFooter>
      </Card>
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this task?</DialogTitle>
            <DialogDescription>
              This will permanently remove “{taskData.title}”. This action can’t
              be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" disabled={loading}>
                Cancel
              </Button>
            </DialogClose>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={loading}
            >
              {loading ? "Deleting…" : "Delete task"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
