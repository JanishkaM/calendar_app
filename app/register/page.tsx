"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

export default function RegisterPage() {
  const router = useRouter();
  const [accountType, setAccountType] = useState<"user" | "company">("user");
  const [submitting, setSubmitting] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (password.length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      const form = new FormData(event.currentTarget);
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountType,
          name: form.get("name"),
          description: form.get("description"),
          email: form.get("email"),
          password,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        toast.error(result.error ?? "We couldn’t create your account. Please try again.");
        return;
      }
      if (accountType === "company" && result.companyCode) {
        toast.success(`Company created. Your join code is ${result.companyCode}. Save it to share with users.`);
      } else {
        toast.success("Your account has been created.");
      }
      router.push("/");
    } catch (error) {
      if (process.env.NODE_ENV !== "production") {
        console.error("[register] Request failed:", error);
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
          <CardTitle className="text-2xl font-bold">Create an account</CardTitle>
          <CardDescription>Register as a user or create a company account.</CardDescription>
        </CardHeader>
        <CardContent className="px-6 py-6 sm:px-8 sm:py-8">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="flex flex-col gap-2">
              <Label>Account type</Label>
              <ToggleGroup
                type="single"
                value={accountType}
                onValueChange={(value) => {
                  if (value) setAccountType(value as "user" | "company");
                }}
                variant="outline"
                className="w-full"
                aria-label="Account type"
              >
                <ToggleGroupItem value="user" className="flex-1">User account</ToggleGroupItem>
                <ToggleGroupItem value="company" className="flex-1">Company account</ToggleGroupItem>
              </ToggleGroup>
            </div>

            {accountType === "user" ? (
              <div className="space-y-2">
                <Label htmlFor="user-name">Name</Label>
                <Input id="user-name" name="name" autoComplete="name" required />
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor="company-name">Company name</Label>
                  <Input id="company-name" name="name" autoComplete="organization" required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="company-description">Description</Label>
                  <Textarea id="company-description" name="description" required />
                </div>
              </>
            )}

            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" autoComplete="email" required />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              <p className="text-xs text-muted-foreground">Use at least 8 characters.</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirm-password">Confirm password</Label>
              <Input
                id="confirm-password"
                name="confirm_password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                aria-invalid={confirmPassword.length > 0 && password !== confirmPassword}
                required
              />
              {confirmPassword.length > 0 && password !== confirmPassword && (
                <p className="text-sm text-destructive">Passwords do not match.</p>
              )}
            </div>

            <Button type="submit" className="w-full" disabled={submitting}>
              Create {accountType === "company" ? "company" : "user"} account
            </Button>
          </form>
          <p className="mt-5 text-center text-sm text-muted-foreground">
            Already registered? <Link className="font-medium text-primary underline" href="/login">Log in</Link>
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
