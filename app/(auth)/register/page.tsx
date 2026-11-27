import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import { isGithubAuthConfigured, isGoogleAuthConfigured } from "@/lib/env";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Create workspace" };
export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");
  return (
    <RegisterForm
      providers={{ google: isGoogleAuthConfigured, github: isGithubAuthConfigured }}
    />
  );
}
