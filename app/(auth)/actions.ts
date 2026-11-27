"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { serverEnv } from "@/lib/env";

export interface SignInState {
  error?: string;
  hint?: string;
}

export interface SignUpState {
  error?: string;
  verificationRequired?: boolean;
  email?: string;
}

const emailField = z.string().trim().email("Enter a valid email address.");

const signInSchema = z.object({
  email: emailField,
  password: z.string().min(1, "Enter your password."),
});

const signUpSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Tell us what to call you.")
    .max(80, "Keep your name under 80 characters."),
  email: emailField,
  password: z.string().min(8, "Use at least 8 characters for your password."),
});

function safeNext(value: FormDataEntryValue | null): string {
  return typeof value === "string" && value.startsWith("/dashboard") ? value : "/dashboard";
}

/** Normalises the `{ error }` returned by Managed Neon Auth into a message. */
function authErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) return message;
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

function errorStatus(error: unknown): number | null {
  const status =
    error && typeof error === "object" && "status" in error
      ? (error as { status?: unknown }).status
      : undefined;
  return typeof status === "number" ? status : null;
}

export async function signInAction(
  _previous: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check your details and try again." };
  }

  const { error } = await auth.signIn.email(parsed.data);

  if (error) {
    const status = errorStatus(error);
    if (status === 401 || status === 400) {
      return {
        error: "Email or password is incorrect.",
        hint: "Accounts created in the previous sign-in system need to register again with the same email — your workspace, posts and connections reattach automatically.",
      };
    }
    return { error: authErrorMessage(error, "Could not sign in with those details.") };
  }

  redirect(safeNext(formData.get("next")));
}

export async function signUpAction(
  _previous: SignUpState,
  formData: FormData,
): Promise<SignUpState> {
  const parsed = signUpSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check your details and try again." };
  }

  const { data, error } = await auth.signUp.email(parsed.data);

  if (error) {
    if (/exist/i.test(error.message ?? "")) {
      return { error: "An account with that email already exists. Sign in instead." };
    }
    return { error: authErrorMessage(error, "Could not create the account.") };
  }

  // Managed Auth can require email verification on the branch; if so, the
  // account exists but no session was issued yet.
  if (!data?.user) {
    return {
      verificationRequired: true,
      email: parsed.data.email,
    };
  }

  redirect("/dashboard");
}

export async function signInSocialAction(formData: FormData): Promise<void> {
  const provider = formData.get("provider") === "github" ? "github" : "google";
  const next = safeNext(formData.get("next"));

  /**
   * Neo Auth resolves a relative callbackURL against its own host, so the
   * verifier would land on neonauth.tech instead of the app. Send an absolute
   * URL built from this request's origin (localhost in dev, Vercel in prod).
   */
  const requestHeaders = await headers();
  const host = requestHeaders.get("host");
  const protocol = requestHeaders.get("x-forwarded-proto") ?? "http";
  const origin = host ? `${protocol}://${host}` : serverEnv.appUrl;
  const callbackURL = new URL(next, origin).toString();

  const { data, error } = await auth.signIn.social({
    provider,
    callbackURL,
  });

  if (error || !data?.url) redirect("/login?error=oauth");
  redirect(data.url);
}

export async function signOutAction(): Promise<void> {
  const { error } = await auth.signOut();
  if (error) {
    // A provider hiccup must not trap someone in a session they asked to end.
    console.warn("[socialiq] Neon Auth sign-out failed:", error.message);
  }
  redirect("/login");
}

export interface ResetRequestState {
  status: "idle" | "sent" | "error";
  message?: string;
}

export async function requestResetAction(
  _previous: ResetRequestState,
  formData: FormData,
): Promise<ResetRequestState> {
  const parsed = emailField.safeParse(formData.get("email"));
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Invalid email." };
  }

  const sent: ResetRequestState = {
    status: "sent",
    message: "If that address has an account, a reset link is on its way.",
  };

  const { error } = await auth.requestPasswordReset({
    email: parsed.data,
    redirectTo: `${serverEnv.appUrl}/reset-password`,
  });

  if (error) {
    // Never reveal whether an address exists; only a real outage is reported.
    const status = errorStatus(error);
    if (status !== null && status < 500) return sent;
    return {
      status: "error",
      message: authErrorMessage(error, "Password reset is temporarily unavailable."),
    };
  }

  return sent;
}

export interface ResetPasswordState {
  status: "idle" | "success" | "error";
  message?: string;
}

export async function resetPasswordAction(
  _previous: ResetPasswordState,
  formData: FormData,
): Promise<ResetPasswordState> {
  const parsed = z
    .object({
      token: z.string().min(10, "The reset link is incomplete."),
      password: z.string().min(8, "Use at least 8 characters."),
    })
    .safeParse({
      token: formData.get("token"),
      password: formData.get("password"),
    });

  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Check the form." };
  }

  const { error } = await auth.resetPassword({
    newPassword: parsed.data.password,
    token: parsed.data.token,
  });

  if (error) {
    return {
      status: "error",
      message: authErrorMessage(
        error,
        "This reset link is invalid or has expired. Request a new one.",
      ),
    };
  }

  return { status: "success", message: "Password updated. You can sign in now." };
}
