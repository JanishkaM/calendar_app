import TaskForm from "@/components/task-form";

export default async function NewTaskPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date } = await searchParams;
  return <TaskForm initialDateParam={date} />;
}
