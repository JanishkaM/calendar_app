"use client";

import { Button } from "@/components/ui/button";
import {
  CalendarDays,
  CalendarRange,
  ListTodo,
  Plus,
  Settings,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  { href: "/task/new", label: "Add task", icon: Plus },
  { href: "/tasks", label: "Task list", icon: ListTodo },
  { href: "/", label: "Day calendar", icon: CalendarDays },
  { href: "/calendar", label: "Full calendar", icon: CalendarRange },
  { href: "/settings", label: "Settings", icon: Settings },
];

export default function BottomNavigation() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main navigation"
      className="fixed inset-x-0 bottom-0 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
    >
      <div className="mx-auto flex h-14 w-full max-w-4xl items-stretch justify-around px-1">
        {items.map(({ href, label, icon: Icon }) => {
          const active =
            href === "/"
              ? pathname === "/"
              : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Button
              key={href}
              asChild
              variant="ghost"
              className={`relative h-full min-w-0 flex-1 flex-col gap-1 rounded-none px-0.5 text-[10px] leading-none transition-colors sm:text-xs ${
                active
                  ? "bg-primary font-semibold text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                  : "text-muted-foreground"
              }`}
            >
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                aria-label={label}
              >
                <Icon aria-hidden="true" />
                <span className="truncate">{label}</span>
              </Link>
            </Button>
          );
        })}
      </div>
    </nav>
  );
}
