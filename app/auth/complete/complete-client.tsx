"use client";

import { useEffect, useRef, useState } from "react";

type State = { phase: "working" } | { phase: "error"; message: string };

export function SocialComplete({ next }: { next: string }) {
  const [state, setState] = useState<State>({ phase: "working" });
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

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

    fetch("/api/auth/social", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (response) => {
        if (!response.ok) {
          const body = (await response.json().catch(() => null)) as { error?: string } | null;
          throw new Error(body?.error ?? "This sign-in link is invalid or has expired.");
        }
        window.location.replace(next);
      })
      .catch((error: unknown) => {
        setState({
          phase: "error",
          message: error instanceof Error ? error.message : "Could not finish sign-in.",
        });
      });
  }, [next]);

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
