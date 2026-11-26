"use client";

import { useState } from "react";
import Image from "next/image";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

type Provider = "google" | "github";

const PROVIDERS: Array<{ id: Provider; label: string; logo: string }> = [
  { id: "google", label: "Google", logo: "/auth-google.svg" },
  { id: "github", label: "GitHub", logo: "/auth-github.svg" },
];

/**
 * CloudHike hands the session token back in the URL fragment, so the browser is
 * sent to our own /auth/complete page rather than straight into the dashboard.
 */
export function SocialButtons({
  authUrl,
  next,
  disabled,
}: {
  authUrl: string | null;
  next: string;
  disabled?: boolean;
}) {
  const [pending, setPending] = useState<Provider | null>(null);

  if (!authUrl) return null;

  function start(provider: Provider) {
    setPending(provider);
    const target = `${window.location.origin}/auth/complete?next=${encodeURIComponent(next)}`;
    window.location.href = `${authUrl}/social/${provider}?to=${encodeURIComponent(target)}`;
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {PROVIDERS.map((provider) => (
          <Button
            key={provider.id}
            type="button"
            variant="outline"
            className="h-9 gap-2"
            disabled={disabled || pending !== null}
            onClick={() => start(provider.id)}
          >
            {pending === provider.id ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Image
                src={provider.logo}
                alt=""
                width={16}
                height={16}
                unoptimized
                className="size-4"
              />
            )}
            <span>{provider.label}</span>
          </Button>
        ))}
      </div>

      <div className="flex items-center gap-3" aria-hidden>
        <span className="h-px flex-1 bg-border" />
        <span className="text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">
          or use email
        </span>
        <span className="h-px flex-1 bg-border" />
      </div>
    </div>
  );
}
