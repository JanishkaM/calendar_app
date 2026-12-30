import DayCalendarPage from "@/components/day-calendar-page";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const { date } = await searchParams;
  return <DayCalendarPage initialDateParam={date} />;
}
