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
import { CUSTOM_OAUTH_REDIRECT_URI, listAuthConfigs } from "@/lib/composio";
import { connectPlatform } from "../../actions/connections";

export const metadata: Metadata = { title: "Connect an account" };
export const dynamic = "force-dynamic";

const ERROR_COPY: Record<string, string> = {
  composio_missing: "COMPOSIO_API_KEY is missing, so no OAuth flow can start.",
  no_auth_config:
    "Composio has no auth config for this toolkit in the project the app's COMPOSIO_API_KEY belongs to, and no app credentials were found to create one. Either add THREADS_CLIENT_ID/THREADS_CLIENT_SECRET (or TIKTOK_*) to the environment, or create the auth config in that same Composio project (Auth configs → new → OAuth2 with your own credentials), then press Connect.",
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
      <>Allow-list the redirect URI below (TikTok only accepts HTTPS), then set{" "}
        <code className="font-mono text-[11px]">TIKTOK_CLIENT_ID</code> and{" "}
        <code className="font-mono text-[11px]">TIKTOK_CLIENT_SECRET</code> in the environment.</>,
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
      <>Allow-list the redirect URI below in the Meta app, then set{" "}
        <code className="font-mono text-[11px]">THREADS_CLIENT_ID</code> and{" "}
        <code className="font-mono text-[11px]">THREADS_CLIENT_SECRET</code> in the environment.</>,
    ],
    caveat: "While the Meta app is in development mode, only accounts added as testers can authorize it.",
  },
};

/** Masked fingerprint so a key/project mismatch is obvious without printing the key. */
function composioKeyHint(): string {
  const key = serverEnv.composio.apiKey;
  if (!key) return "not set";
  return `${key.slice(0, 3)}…${key.slice(-4)}`;
}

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
    try {
      const configs = await listAuthConfigs();
      const configured = new Set(configs.map((config) => config.toolkitSlug));
      for (const platform of PLATFORM_LIST) authConfigReady[platform.key] = configured.has(platform.key);
    } catch {
      configLookupFailed = true;
    }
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
          Get credentials
        </a>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {PLATFORM_LIST.map((platform) => {
          const needsOwnApp = COMPOSIO_NEEDS_OWN_OAUTH.includes(platform.key);
          const ready = authConfigReady[platform.key];
          return (
          <article
            key={platform.key}
            id={`connect-${platform.key}`}
            className="surface flex scroll-mt-24 flex-col p-4"
          >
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
                    {ready
                      ? "Auth config ready"
                      : needsOwnApp
                        ? "No auth config in Composio"
                        : "No auth config yet"}
                  </p>
                )}
              </div>
              <form action={connectPlatform}>
                <input type="hidden" name="platform" value={platform.key} />
                <Button type="submit" size="lg" disabled={!isComposioConfigured}>
                  Connect
                </Button>
              </form>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-border pt-3 xl:grid-cols-4">
              {(
                [
                  ["Publish", platform.capabilities.publish],
                  ["Comments", platform.capabilities.readComments],
                  ["Reply", platform.capabilities.reply],
                  ["Like", platform.capabilities.like],
                ] as const
              ).map(([label, state]) => (
                <div key={label} className="flex min-w-0 flex-col items-start gap-1">
                  <p className="text-[10px] font-medium uppercase tracking-[0.1em] text-muted-foreground">
                    {label}
                  </p>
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
              {needsOwnApp && !ready && isComposioConfigured ? (
                <a
                  href="#provider-setup"
                  className="mt-2 flex items-center justify-between gap-2 rounded-md bg-[var(--warn-soft)] px-2 py-1.5 text-[11px] leading-relaxed text-[var(--warn-ink)]"
                >
                  Composio has no managed {platform.label} app, so Connect needs an auth config built
                  from your app credentials (env vars or dashboard).{" "}
                  <span className="shrink-0 font-medium underline underline-offset-2">
                    Get credentials
                  </span>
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
          title="Your TikTok and Threads OAuth app"
          description="Composio has no managed app for these two networks, so they connect through an OAuth app you register once in the provider's portal."
        />
        <div className="grid gap-3 lg:grid-cols-2">
          <SetupCard platform="tiktok" />
          <SetupCard platform="threads" />
        </div>
        <p className="mt-3 text-[11.5px] leading-relaxed text-muted-foreground">
          Redirect URI to allow-list in the app and on the Composio auth config:{" "}
          <code className="break-all rounded border border-border bg-muted px-1 py-0.5 font-mono text-[10.5px]">
            {CUSTOM_OAUTH_REDIRECT_URI}
          </code>
        </p>
        <p className="mt-2 text-[11.5px] leading-relaxed text-muted-foreground">
          Credentials live in Composio, never in SchedulAl. Once the auth config exists, the card
          above shows Connect and runs the provider&apos;s own OAuth screen like every other network.
        </p>
        <p className="mt-2 text-[11.5px] leading-relaxed text-muted-foreground">
          This app talks to one Composio project: the one whose API key ends in{" "}
          <code className="rounded border border-border bg-muted px-1 py-0.5 font-mono text-[10.5px]">
            {composioKeyHint()}
          </code>
          . An auth config created in any other project is invisible here.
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
