"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type State = { phase: "working" } | { phase: "error"; message: string };

export function SocialComplete({ next }: { next: string }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ phase: "working" });
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    void (async () => {
      // Let the effect finish before state changes so no render cascades.
      await Promise.resolve();

      const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const token = params.get("token");
      const providerError = params.get("error") ?? params.get("error_description");

      // Keep the token out of history and out of any later navigation.
      window.history.replaceState(null, "", window.location.pathname + window.location.search);

      if (!token) {
        setState({
          phase: "error",
          message: providerError
            ? `The provider did not complete sign-in: ${providerError}`
            : "This sign-in link is missing its token. Start again from the sign-in page.",
        });
        return;
      }

      try {
        const response = await fetch("/api/auth/social", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ token }),
        });
        if (!response.ok) {
          const body = (await response.json().catch(() => null)) as { error?: string } | null;
          throw new Error(body?.error ?? "This sign-in link is invalid or has expired.");
        }
        router.replace(next);
        router.refresh();
      } catch (error) {
        setState({
          phase: "error",
          message: error instanceof Error ? error.message : "Could not finish sign-in.",
        });
      }
    })();
  }, [next, router]);

  return (
    <div>
      <p className="label-caps mb-2">Social sign-in</p>
      <h1 className="page-title mb-3">Finishing sign-in</h1>
      {state.phase === "working" ? (
        <p className="text-[13px] leading-relaxed text-muted-foreground">
          Confirming the account with CloudHike Auth and opening your workspace…
        </p>
      ) : (
        <>
          <p role="alert" className="rounded-md bg-[var(--danger-soft)] px-3 py-2 text-[12px] text-[var(--danger-ink)]">
            {state.message}
          </p>
          <p className="mt-3 text-[12.5px] text-muted-foreground">
            Try again from the{" "}
            <a href="/login" className="font-medium text-foreground underline underline-offset-4">
              sign-in page
            </a>
            .
          </p>
        </>
      )}
    </div>
  );
}
