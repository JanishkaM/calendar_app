"use client";
import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Button } from "./ui/button";
import { Monitor, Moon, Sun } from "lucide-react";

export default function ThemeTrigger() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  if (!mounted) {
    return null;
  }

  return (
    <Button
      onClick={() =>
        setTheme(
          theme === "dark" ? "light" : theme === "light" ? "system" : "dark"
        )
      }
      variant="outline"
      className="w-full justify-start"
    >
      <Sun
        aria-hidden="true"
        style={theme === "light" ? undefined : { display: "none" }}
      />
      <Moon
        aria-hidden="true"
        style={theme === "dark" ? undefined : { display: "none" }}
      />
      <Monitor
        aria-hidden="true"
        style={theme === "system" ? undefined : { display: "none" }}
      />
      <span>Theme: {theme}</span>
      <span className="ml-auto text-muted-foreground">Change</span>
    </Button>
  );
}
