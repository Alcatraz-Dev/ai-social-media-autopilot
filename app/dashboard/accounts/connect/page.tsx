import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Check, ExternalLink, KeyRound } from "lucide-react";
import {
  COMPOSIO_NEEDS_OWN_OAUTH,
  PLATFORM_LIST,
  PLATFORM_SPECS,
  capabilityLabel,
  type Platform,
} from "@/lib/platforms";
import { isComposioConfigured, serverEnv } from "@/lib/env";
import { PageHeader, SectionHeading } from "@/components/page-header";
import { PlatformIcon } from "@/components/platform-badge";
import { CapabilityPill } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { listAuthConfigs } from "@/lib/composio";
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

const SETUP_GUIDES: Record<
  "tiktok" | "threads",
  { developerUrl: string; developerLabel: string; scopes: string[]; steps: React.ReactNode[]; caveat: string }
> = {
  tiktok: {
    developerUrl: "https://developers.tiktok.com",
    developerLabel: "developers.tiktok.com",
    scopes: ["user.info.basic", "video.upload", "video.publish"],
    steps: [
      <>Create an app and add <strong className="font-medium text-foreground">Login Kit</strong> plus{" "}
        <strong className="font-medium text-foreground">Content Posting API</strong>.</>,
      <>Add the scopes listed below to the app.</>,
      <>In Composio, create an OAuth2 auth config for TikTok. It shows the redirect URI — paste it
        into the TikTok app (TikTok only accepts HTTPS), then save the client key and secret in
        Composio.</>,
    ],
    caveat: "Direct Post needs an app audit. Until it passes, publishes land in the creator's TikTok inbox as drafts — SOCIALIQ reports that instead of claiming a direct post.",
  },
  threads: {
    developerUrl: "https://developers.facebook.com/apps",
    developerLabel: "developers.facebook.com",
    scopes: ["threads_basic", "threads_content_publish"],
    steps: [
      <>Create a Meta app and add the <strong className="font-medium text-foreground">Threads API</strong> use case.</>,
      <>Copy the Threads App ID and App Secret from the Threads API settings.</>,
      <>Create an OAuth2 auth config for Threads in Composio, paste Composio&apos;s redirect URI into the
        Meta app, and save the credentials in Composio.</>,
    ],
    caveat: "While the Meta app is in development mode, only accounts added as testers can authorize it.",
  },
};

function SetupCard({ platform }: { platform: "tiktok" | "threads" }) {
  const spec = PLATFORM_SPECS[platform];
  const guide = SETUP_GUIDES[platform];

  return (
    <article className="surface flex flex-col p-4">
      <div className="flex items-center gap-3">
        <PlatformIcon platform={platform} size={34} />
        <div>
          <p className="text-[13.5px] font-medium">{spec.label}</p>
          <p className="text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground">
            Own OAuth app
          </p>
        </div>
        <a
          href={guide.developerUrl}
          target="_blank"
          rel="noreferrer"
          className="ml-auto inline-flex shrink-0 items-center gap-1 text-[11.5px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
        >
          {guide.developerLabel} <ExternalLink className="size-3" aria-hidden />
        </a>
      </div>

      <ol className="mt-4 space-y-2.5">
        {guide.steps.map((step, index) => (
          <li key={index} className="flex gap-2.5 text-[12px] leading-relaxed text-muted-foreground">
            <span className="mt-[1px] flex size-4 shrink-0 items-center justify-center rounded-full border border-border text-[10px] font-medium text-foreground">
              {index + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>

      <div className="mt-4">
        <p className="label-caps mb-1.5">Scopes to request</p>
        <div className="flex flex-wrap gap-1.5">
          {guide.scopes.map((scope) => (
            <code key={scope} className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10.5px]">
              {scope}
            </code>
          ))}
        </div>
      </div>

      <p className="mt-auto pt-4 text-[11px] leading-relaxed text-muted-foreground">{guide.caveat}</p>
    </article>
  );
}

export default async function ConnectPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; platform?: string }>;
}) {
  const params = await searchParams;

  // Live state from Composio: a toolkit with no auth config cannot start OAuth, so
  // the card says so instead of offering a button that is guaranteed to fail.
  const authConfigReady: Partial<Record<Platform, boolean>> = {};
  let configLookupFailed = false;
  if (isComposioConfigured) {
    const results = await Promise.all(
      PLATFORM_LIST.map(async (platform) => {
        try {
          const configs = await listAuthConfigs(platform.key);
          return [platform.key, configs.length > 0] as const;
        } catch {
          return [platform.key, null] as const;
        }
      }),
    );
    configLookupFailed = results.some(([, ready]) => ready === null);
    for (const [key, ready] of results) authConfigReady[key] = ready === true;
  }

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

      {configLookupFailed && (
        <div className="mb-5 rounded-lg border border-[var(--danger-ink)]/20 bg-[var(--danger-soft)] px-4 py-3 text-[12.5px] text-[var(--danger-ink)]">
          Composio did not return the auth config list, so the readiness badges below are not
          reliable. Check the project API key, then reload.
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

      <div className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-border bg-card px-4 py-3">
        <div className="flex items-center gap-2">
          <Check className="size-3.5 text-[var(--success-ink)]" aria-hidden />
          <span className="text-[12px]">
            <strong className="font-medium">Managed by Composio</strong>{" "}
            <span className="text-muted-foreground">— connect in one click</span>
          </span>
        </div>
        <div className="flex items-center gap-1">
          {PLATFORM_LIST.filter((platform) => !COMPOSIO_NEEDS_OWN_OAUTH.includes(platform.key)).map((platform) => (
            <span key={platform.key} title={platform.label}>
              <PlatformIcon platform={platform.key} size={20} />
            </span>
          ))}
        </div>
        <span className="hidden h-4 w-px bg-border sm:block" aria-hidden />
        <div className="flex items-center gap-2">
          <KeyRound className="size-3.5 text-[var(--warn-ink)]" aria-hidden />
          <span className="text-[12px]">
            <strong className="font-medium">Your OAuth app</strong>{" "}
            <span className="text-muted-foreground">— TikTok and Threads</span>
          </span>
        </div>
        <a href="#provider-setup" className="ml-auto text-[11.5px] font-medium underline underline-offset-2">
          Setup steps
        </a>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {PLATFORM_LIST.map((platform) => {
          const needsOwnApp = COMPOSIO_NEEDS_OWN_OAUTH.includes(platform.key);
          const ready = authConfigReady[platform.key];
          return (
          <article key={platform.key} className="surface flex flex-col p-4">
            <div className="flex items-start gap-3">
              <PlatformIcon platform={platform.key} size={40} />
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-medium">{platform.label}</p>
                <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                  {platform.organization} · {platform.tagline}
                </p>
                {isComposioConfigured && (
                  <p
                    className={
                      ready
                        ? "mt-1.5 inline-flex items-center gap-1 text-[10.5px] font-medium text-[var(--success-ink)]"
                        : "mt-1.5 inline-flex items-center gap-1 text-[10.5px] font-medium text-[var(--warn-ink)]"
                    }
                  >
                    <span className="size-1.5 rounded-full bg-current" aria-hidden />
                    {ready ? "Auth config ready" : "No auth config yet"}
                  </p>
                )}
              </div>
              {ready ? (
                <form action={connectPlatform}>
                  <input type="hidden" name="platform" value={platform.key} />
                  <Button type="submit" size="lg">
                    Connect
                  </Button>
                </form>
              ) : needsOwnApp ? (
                <a
                  href="#provider-setup"
                  className="inline-flex h-9 items-center rounded-lg border border-border bg-background px-3 text-[12.5px] font-medium hover:bg-muted"
                >
                  Setup
                </a>
              ) : isComposioConfigured ? (
                <a
                  href="https://dashboard.composio.dev"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-border bg-background px-3 text-[12.5px] font-medium hover:bg-muted"
                >
                  Create config <ExternalLink className="size-3" aria-hidden />
                </a>
              ) : (
                <Button type="submit" size="lg" disabled>
                  Connect
                </Button>
              )}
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
              {needsOwnApp ? (
                <a
                  href="#provider-setup"
                  className="mt-2 flex items-center justify-between gap-2 rounded-md bg-[var(--warn-soft)] px-2 py-1.5 text-[11px] leading-relaxed text-[var(--warn-ink)]"
                >
                  No managed OAuth — add your own app config in Composio first.
                  <span className="shrink-0 font-medium underline underline-offset-2">Steps</span>
                </a>
              ) : !ready && isComposioConfigured ? (
                <p className="mt-2 rounded-md bg-[var(--warn-soft)] px-2 py-1.5 text-[11px] leading-relaxed text-[var(--warn-ink)]">
                  This Composio project has no {platform.label} auth config. Managed OAuth is
                  available — create the auth config, then reload this page.
                </p>
              ) : null}
            </div>
          </article>
          );
        })}
      </div>

      <section id="provider-setup" className="mt-8 scroll-mt-24">
        <SectionHeading
          title="Connect TikTok and Threads"
          description="Composio's managed credentials cover four networks. These two need an OAuth app registered under your own developer account — created once, in the provider's portal."
        />
        <div className="grid gap-3 lg:grid-cols-2">
          <SetupCard platform="tiktok" />
          <SetupCard platform="threads" />
        </div>
        <p className="mt-3 text-[11.5px] leading-relaxed text-muted-foreground">
          Both auth configs are created in the Composio dashboard. Once they exist, Connect here
          runs the provider&apos;s own OAuth screen like every other network.
        </p>
      </section>

      <p className="mt-6 text-[11.5px] leading-relaxed text-muted-foreground">
        SOCIALIQ never scrapes a network or uses an unofficial API. If a capability needs provider
        approval, the interface disables it and says why. OAuth callbacks return to{" "}
        <span className="font-mono">{serverEnv.appUrl}/dashboard/accounts</span>.
      </p>
    </div>
  );
}
