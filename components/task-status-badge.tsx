import { Badge } from "@/components/ui/badge";
import { Task } from "@/types/task.type";

const statusVariants: Record<Task["status"], "default" | "secondary" | "outline"> = {
  pending: "secondary",
  in_progress: "default",
  shift: "outline",
  done: "secondary",
};

const statusLabels: Record<Task["status"], string> = {
  pending: "Pending",
  in_progress: "In progress",
  shift: "Shifted",
  done: "Done",
};

export function TaskStatusBadge({ status }: { status: Task["status"] }) {
  return (
      <Badge variant={statusVariants[status]}>
      {statusLabels[status]}
    </Badge>
  );
}
