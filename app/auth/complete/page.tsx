import type { Metadata } from "next";
import Link from "next/link";
import { SocialComplete } from "./complete-client";

export const metadata: Metadata = {
  title: "Finishing sign-in",
  robots: { index: false, follow: false },
};

/**
 * `to` target for CloudHike social OAuth. The token arrives in the fragment so
 * it never reaches a server log or referrer; this page hands it to our API.
 */
export default async function SocialCompletePage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const destination = next?.startsWith("/dashboard") ? next : "/dashboard";

  return (
    <div className="mx-auto w-full max-w-sm">
      <SocialComplete next={destination} />
      <p className="mt-6 text-center text-[12px] text-muted-foreground">
        <Link href="/login" className="underline underline-offset-4 hover:text-foreground">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
