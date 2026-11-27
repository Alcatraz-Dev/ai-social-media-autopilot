import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { isGithubAuthConfigured, isGoogleAuthConfigured } from "@/lib/env";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");

  const { next } = await searchParams;
  const destination = next?.startsWith("/dashboard") ? next : "/dashboard";

  return (
    <LoginForm
      next={destination}
      providers={{ google: isGoogleAuthConfigured, github: isGithubAuthConfigured }}
    />
  );
}
