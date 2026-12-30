"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

export default function LoginPage() {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: form.get("email"),
          password: form.get("password"),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        toast.error(result.error ?? "We couldn’t log you in. Check your details and try again.");
        return;
      }
      toast.success("You’re logged in.");
      router.push("/");
    } catch (error) {
      if (process.env.NODE_ENV !== "production") {
        console.error("[login] Request failed:", error);
      }
      toast.error("We couldn’t reach the server. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto min-h-[75vh] w-full max-w-4xl px-4 pb-12">
      <Card className="gap-0 overflow-hidden py-0">
        <CardHeader className="border-b px-6 py-6 sm:px-8">
          <CardTitle className="text-2xl font-bold">Log in</CardTitle>
          <CardDescription>Use your account email and password.</CardDescription>
        </CardHeader>
        <CardContent className="px-6 py-6 sm:px-8 sm:py-8">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" autoComplete="email" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input id="password" name="password" type="password" autoComplete="current-password" required />
            </div>
            <Button type="submit" className="w-full" disabled={submitting}>
              Log in
            </Button>
          </form>
          <p className="mt-5 text-center text-sm text-muted-foreground">
            Need an account? <Link className="font-medium text-primary underline" href="/register">Sign up</Link>
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
