import type { Metadata } from "next";
import Link from "next/link";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>;
}) {
  const { token, error } = await searchParams;

  if (!token) {
    return (
      <div>
        <p className="label-caps mb-2">Account recovery</p>
        <h1 className="page-title mb-3">Link incomplete</h1>
        <p className="text-[13px] leading-relaxed text-muted-foreground">
          This page needs a valid reset token. Request a new link and open it from the same browser.
        </p>
        {error && (
          <p className="mt-4 rounded-md bg-[var(--danger-soft)] px-3 py-2 text-[12px] text-[var(--danger-ink)]">
            The provider reported: {error}
          </p>
        )}
        <Link
          href="/forgot-password"
          className="mt-5 inline-block text-[12.5px] font-medium text-foreground underline underline-offset-4"
        >
          Request a new link
        </Link>
      </div>
    );
  }

  return <ResetForm token={token} />;
}
