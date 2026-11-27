"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SocialButtons } from "@/components/auth/social-buttons";
import { signUpAction, type SignUpState } from "../actions";

const initial: SignUpState = {};

export function RegisterForm({
  providers,
}: {
  providers: Record<"google" | "github", boolean>;
}) {
  const [state, action, pending] = useActionState(signUpAction, initial);

  if (state.verificationRequired) {
    return (
      <div>
        <p className="label-caps mb-2">Almost there</p>
        <h1 className="page-title mb-3">Verify your email</h1>
        <p className="text-[13px] leading-relaxed text-muted-foreground">
          The account for <span className="font-medium text-foreground">{state.email}</span> was
          created. Open the verification link in your inbox, then sign in to create your workspace.
        </p>

        <Link href="/login">
          <Button className="mt-5 h-9 w-full">Go to sign in</Button>
        </Link>
      </div>
    );
  }

  return (
    <div>
      <p className="label-caps mb-2">Get started</p>
      <h1 className="page-title mb-1">Create your workspace</h1>
      <p className="mb-6 text-[13px] text-muted-foreground">
        One workspace per account. Connect channels whenever you are ready.
      </p>

      <div className="mb-5">
        <SocialButtons next="/dashboard" providers={providers} />
      </div>

      <form action={action} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="name">Your name</Label>
          <Input
            id="name"
            name="name"
            autoComplete="name"
            required
            placeholder="Alex Rivera"
            className="h-9"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="email">Work email</Label>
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
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            placeholder="At least 8 characters"
            className="h-9"
          />
        </div>

        {state.error && (
          <p role="alert" className="rounded-md bg-[var(--danger-soft)] px-3 py-2 text-[12px] text-[var(--danger-ink)]">
            {state.error}
          </p>
        )}

        <Button type="submit" className="h-9 w-full" disabled={pending}>
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {pending ? "Creating workspace…" : "Create workspace"}
        </Button>
      </form>

      <p className="mt-3 text-center text-[11.5px] leading-relaxed text-muted-foreground">
        Had an account before the auth migration? Use the same email — your existing workspace,
        posts and connections reattach automatically.
      </p>

      <p className="mt-4 text-center text-[12.5px] text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-foreground underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </div>
  );
}
