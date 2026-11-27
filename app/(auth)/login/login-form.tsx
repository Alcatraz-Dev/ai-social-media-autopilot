"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SocialButtons } from "@/components/auth/social-buttons";
import { signInAction, type SignInState } from "../actions";

const initial: SignInState = {};

export function LoginForm({
  next,
  providers,
}: {
  next: string;
  providers: Record<"google" | "github", boolean>;
}) {
  const [state, action, pending] = useActionState(signInAction, initial);

  return (
    <div>
      <p className="label-caps mb-2">Welcome back</p>
      <h1 className="page-title mb-1">Sign in</h1>
      <p className="mb-6 text-[13px] text-muted-foreground">
        Your workspace, queue and automation rules are waiting.
      </p>

      <div className="mb-5">
        <SocialButtons next={next} providers={providers} />
      </div>

      <form action={action} className="space-y-4" noValidate>
        <input type="hidden" name="next" value={next} />
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="you@company.com"
            className="h-9"
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link href="/forgot-password" className="text-[11.5px] text-muted-foreground hover:text-foreground">
              Forgot password?
            </Link>
          </div>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            placeholder="••••••••"
            className="h-9"
          />
        </div>

        {state.error && (
          <div
            role="alert"
            className="rounded-md bg-[var(--danger-soft)] px-3 py-2 text-[12px] text-[var(--danger-ink)]"
          >
            <p>{state.error}</p>
            {state.hint && (
              <p className="mt-1.5 text-[11.5px] leading-relaxed opacity-90">
                {state.hint}{" "}
                <Link href="/register" className="font-medium underline underline-offset-2">
                  Create the account
                </Link>
              </p>
            )}
          </div>
        )}

        <Button type="submit" className="h-9 w-full" disabled={pending}>
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {pending ? "Signing in…" : "Sign in"}
        </Button>
      </form>

      <p className="mt-5 text-center text-[12.5px] text-muted-foreground">
        No account?{" "}
        <Link href="/register" className="font-medium text-foreground underline underline-offset-4">
          Create one
        </Link>
      </p>
    </div>
  );
}
