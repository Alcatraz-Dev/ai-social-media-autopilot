"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import {
  authErrorMessage,
  CloudHikeAuthError,
  requestCloudHikePasswordReset,
  resetCloudHikePassword,
  signInWithPassword,
  signOutCloudHikeSession,
  signUpWithPassword,
} from "@/lib/cloudhike-auth";
import { serverEnv } from "@/lib/env";
import { clearSessionCookie, readSessionToken, setSessionCookie } from "@/lib/session";

export interface SignInState {
  error?: string;
}

export interface SignUpState {
  error?: string;
  /** CloudHike created the account but requires email verification first. */
  verificationRequired?: boolean;
  email?: string;
}

const emailField = z.string().trim().email("Enter a valid email address.");

const signInSchema = z.object({
  email: emailField,
  password: z.string().min(1, "Enter your password."),
});

const signUpSchema = z.object({
  name: z.string().trim().min(1, "Tell us what to call you.").max(80, "Keep your name under 80 characters."),
  email: emailField,
  password: z.string().min(8, "Use at least 8 characters for your password."),
});

function safeNext(value: FormDataEntryValue | null): string {
  return typeof value === "string" && value.startsWith("/dashboard") ? value : "/dashboard";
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

  try {
    const session = await signInWithPassword(parsed.data);
    await setSessionCookie(session.token);
  } catch (error) {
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

  try {
    const session = await signUpWithPassword(parsed.data);
    if (!session) {
      return { verificationRequired: true, email: parsed.data.email };
    }
    await setSessionCookie(session.token);
  } catch (error) {
    return { error: authErrorMessage(error, "Could not create the account.") };
  }

  redirect("/dashboard");
}

export async function signOutAction(): Promise<void> {
  const token = await readSessionToken();
  if (token) {
    try {
      await signOutCloudHikeSession(token);
    } catch (error) {
      // The local cookie is cleared regardless; a provider hiccup must not trap
      // someone in a session they asked to end.
      console.warn(
        "[socialiq] CloudHike Auth sign-out failed:",
        error instanceof Error ? error.message : error,
      );
    }
  }
  await clearSessionCookie();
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

  try {
    await requestCloudHikePasswordReset(parsed.data, `${serverEnv.appUrl}/reset-password`);
  } catch (error) {
    // Never reveal whether an address exists; only a real outage is reported.
    if (error instanceof CloudHikeAuthError && error.status < 500) return sent;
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

  try {
    await resetCloudHikePassword(parsed.data.token, parsed.data.password);
    return { status: "success", message: "Password updated. You can sign in now." };
  } catch (error) {
    return {
      status: "error",
      message: authErrorMessage(
        error,
        "This reset link is invalid or has expired. Request a new one.",
      ),
    };
  }
}
