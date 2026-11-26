"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resetPasswordAction, type ResetPasswordState } from "../actions";

const initial: ResetPasswordState = { status: "idle" };

export function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPasswordAction, initial);

  if (state.status === "success") {
    return (
      <div>
        <p className="label-caps mb-2">Account recovery</p>
        <h1 className="page-title mb-3">Password updated</h1>
        <p className="text-[13px] leading-relaxed text-muted-foreground">{state.message}</p>
        <Link href="/login">
          <Button className="mt-5 h-9 w-full">Sign in</Button>
        </Link>
      </div>
    );
  }

  return (
    <div>
      <p className="label-caps mb-2">Account recovery</p>
      <h1 className="page-title mb-1">Choose a new password</h1>
      <p className="mb-6 text-[13px] text-muted-foreground">
        Use at least 8 characters. Signing in elsewhere will require the new password.
      </p>

      <form action={action} className="space-y-4">
        <input type="hidden" name="token" value={token} />
        <div className="space-y-1.5">
          <Label htmlFor="password">New password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            className="h-9"
            placeholder="At least 8 characters"
          />
        </div>

        {state.status === "error" && (
          <p role="alert" className="rounded-md bg-[var(--danger-soft)] px-3 py-2 text-[12px] text-[var(--danger-ink)]">
            {state.message}
          </p>
        )}

        <Button type="submit" className="h-9 w-full" disabled={pending}>
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {pending ? "Updating…" : "Update password"}
        </Button>
      </form>

      <p className="mt-5 text-center text-[12.5px] text-muted-foreground">
        <Link href="/forgot-password" className="font-medium text-foreground underline underline-offset-4">
          Request a new link
        </Link>
      </p>
    </div>
  );
}
