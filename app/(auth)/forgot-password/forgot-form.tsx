"use client";

import { useActionState } from "react";
import Link from "next/link";
import { ArrowRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requestResetAction, type ResetRequestState } from "../actions";

const initial: ResetRequestState = { status: "idle" };

export function ForgotForm() {
  const [state, action, pending] = useActionState(requestResetAction, initial);

  return (
    <div>
      <p className="label-caps mb-2">Account recovery</p>
      <h1 className="page-title mb-1">Reset your password</h1>
      <p className="mb-6 text-[13px] text-muted-foreground">
        Enter the email on your account and we will send a single-use reset link.
      </p>

      <form action={action} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" required placeholder="you@company.com" className="h-9" />
        </div>

        {state.status === "sent" && (
          <p className="rounded-md bg-[var(--success-soft)] px-3 py-2.5 text-[12px] text-[var(--success-ink)]">
            {state.message}
          </p>
        )}

        {state.status === "error" && (
          <p role="alert" className="rounded-md bg-[var(--danger-soft)] px-3 py-2 text-[12px] text-[var(--danger-ink)]">
            {state.message}
          </p>
        )}

        <Button type="submit" className="h-9 w-full" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ArrowRight className="size-4" aria-hidden />}
          {pending ? "Sending…" : "Send reset link"}
        </Button>
      </form>

      <p className="mt-5 text-center text-[12.5px] text-muted-foreground">
        <Link href="/login" className="font-medium text-foreground underline underline-offset-4">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
