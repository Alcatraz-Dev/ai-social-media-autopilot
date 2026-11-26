import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ExternalLink, KeyRound } from "lucide-react";
import {
  COMPOSIO_NEEDS_OWN_OAUTH,
  PLATFORM_LIST,
  capabilityLabel,
} from "@/lib/platforms";
import { isComposioConfigured, serverEnv } from "@/lib/env";
import { PageHeader } from "@/components/page-header";
import { PlatformIcon } from "@/components/platform-badge";
import { CapabilityPill } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { connectPlatform } from "../../actions/connections";

export const metadata: Metadata = { title: "Connect an account" };
export const dynamic = "force-dynamic";

const ERROR_COPY: Record<string, string> = {
  composio_missing: "COMPOSIO_API_KEY is missing, so no OAuth flow can start.",
  no_auth_config:
    "No auth config exists for this toolkit in your Composio project. Create one in the Composio dashboard (Auth configs → new). TikTok and Threads cannot use managed credentials and need an OAuth app you own.",
  link_failed: "Composio could not create the authorization link. Check the project API key and toolkit status.",
  unknown_platform: "Unknown platform.",
};

export default async function ConnectPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; platform?: string }>;
}) {
  const params = await searchParams;

  return (
    <div>
      <Link
        href="/dashboard/accounts"
        className="mb-5 inline-flex items-center gap-1.5 text-[12px] text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden /> Accounts
      </Link>

      <PageHeader
        eyebrow="Connect"
        title="Choose a network"
        description="Connecting always runs the network's own OAuth flow. The requirements below are the ones that actually gate publishing and comment access — not marketing copy."
      />

      {params.error && (
        <div className="mb-5 rounded-lg border border-[var(--danger-ink)]/20 bg-[var(--danger-soft)] px-4 py-3 text-[12.5px] text-[var(--danger-ink)]">
          {ERROR_COPY[params.error] ?? decodeURIComponent(params.error)}
        </div>
      )}

      {!isComposioConfigured && (
        <div className="mb-6 rounded-xl border border-border bg-card p-4">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-[var(--warn-soft)] text-[var(--warn-ink)]">
              <KeyRound className="size-4" aria-hidden />
            </span>
            <div>
              <p className="text-[13px] font-medium">Setup required before connecting</p>
              <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[12px] leading-relaxed text-muted-foreground">
                <li>Create a Composio project and copy its API key.</li>
                <li>
                  Add <code className="rounded bg-muted px-1">COMPOSIO_API_KEY</code> to your{" "}
                  <code className="rounded bg-muted px-1">.env</code> file.
                </li>
                <li>
                  Create an auth config for each toolkit you want to use at{" "}
                  <span className="font-mono text-[11px]">dashboard.composio.dev</span>.
                </li>
                <li>Restart the dev server, then return here.</li>
              </ol>
              <a
                href="https://docs.composio.dev"
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1 text-[12px] font-medium underline underline-offset-2"
              >
                Composio documentation <ExternalLink className="size-3" aria-hidden />
              </a>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        {PLATFORM_LIST.map((platform) => (
          <article key={platform.key} className="surface flex flex-col p-4">
            <div className="flex items-start gap-3">
              <PlatformIcon platform={platform.key} size={40} />
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-medium">{platform.label}</p>
                <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                  {platform.organization} · {platform.tagline}
                </p>
              </div>
              <form action={connectPlatform}>
                <input type="hidden" name="platform" value={platform.key} />
                <Button type="submit" size="lg" disabled={!isComposioConfigured}>
                  Connect
                </Button>
              </form>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-border pt-3 text-[11px] sm:grid-cols-4">
              {(
                [
                  ["Publish", platform.capabilities.publish],
                  ["Comments", platform.capabilities.readComments],
                  ["Reply", platform.capabilities.reply],
                  ["Like", platform.capabilities.like],
                ] as const
              ).map(([label, state]) => (
                <div key={label}>
                  <p className="text-muted-foreground">{label}</p>
                  <CapabilityPill state={state} label={capabilityLabel(state)} />
                </div>
              ))}
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <p className="label-caps mb-1">Account requirements</p>
                <ul className="space-y-1 text-[11.5px] leading-relaxed text-muted-foreground">
                  {platform.accountRequirements.map((requirement) => (
                    <li key={requirement} className="flex gap-1.5">
                      <span aria-hidden className="mt-[6px] size-1 shrink-0 rounded-full bg-muted-foreground/60" />
                      {requirement}
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="label-caps mb-1">Limits</p>
                <ul className="space-y-1 text-[11.5px] leading-relaxed text-muted-foreground">
                  <li>{platform.limits.caption.toLocaleString()} characters</li>
                  <li>{platform.limits.hashtags} hashtags</li>
                  <li>
                    {platform.limits.maxImages} images · video to{" "}
                    {Math.round(platform.limits.maxVideoSeconds / 60)} min
                  </li>
                  <li>{platform.limits.aspectRatios.join(" · ")}</li>
                </ul>
              </div>
            </div>

            <div className="mt-3 border-t border-border pt-2.5">
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">
                {platform.notes[0]}
              </p>
              {COMPOSIO_NEEDS_OWN_OAUTH.includes(platform.key) && (
                <p className="mt-2 rounded-md bg-[var(--warn-soft)] px-2 py-1.5 text-[11px] leading-relaxed text-[var(--warn-ink)]">
                  Composio has no managed OAuth for {platform.label}. Add an OAuth app you own
                  (client id + secret) as an auth config in Composio before connecting.
                </p>
              )}
            </div>
          </article>
        ))}
      </div>

      <p className="mt-5 text-[11.5px] leading-relaxed text-muted-foreground">
        SOCIALIQ never scrapes a network or uses an unofficial API. If a capability needs provider
        approval, the interface disables it and says why. OAuth callbacks return to{" "}
        <span className="font-mono">{serverEnv.appUrl}/dashboard/accounts</span>.
      </p>
    </div>
  );
}
