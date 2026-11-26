import type { Metadata } from "next";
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

  return <SocialComplete next={destination} />;
}
