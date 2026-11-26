import type { Metadata } from "next";
import Link from "next/link";
import { count, eq } from "drizzle-orm";
import { ArrowRight, Database, KeyRound, ServerCog, Workflow } from "lucide-react";
import { db } from "@/db";
import { comments, mediaAssets, posts, socialConnections } from "@/db/schema";
import { requireWorkspace } from "@/lib/session";
import { publicConfigStatus, serverEnv } from "@/lib/env";
import { PageHeader, SectionHeading } from "@/components/page-header";
import { SETTINGS_LINKS } from "@/components/app-shell/nav-config";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const { workspace, user } = await requireWorkspace();
  const status = publicConfigStatus();

  const [postRows, connectionRows, mediaRows, commentRows] = await Promise.all([
    db.select({ value: count() }).from(posts).where(eq(posts.workspaceId, workspace.id)),
    db
      .select({ value: count() })
      .from(socialConnections)
      .where(eq(socialConnections.workspaceId, workspace.id)),
    db.select({ value: count() }).from(mediaAssets).where(eq(mediaAssets.workspaceId, workspace.id)),
    db.select({ value: count() }).from(comments).where(eq(comments.workspaceId, workspace.id)),
  ]);

  const integrations = [
    {
      key: "database",
      name: "PostgreSQL · Drizzle",
      configured: Boolean(serverEnv.databaseUrl),
      env: "DATABASE_URL",
      effect: "Accounts, posts, comments, rules and audit logs.",
      required: true,
    },
    {
      key: "ai",
      name: "CloudHike AI",
      configured: status.ai,
      env: "AI_BASE_URL · AI_API_KEY",
      effect: "Captions, adaptation, classification and reply drafting.",
      required: false,
    },
    {
      key: "composio",
      name: "Composio",
      configured: status.composio,
      env: "COMPOSIO_API_KEY",
      effect: "OAuth connections, publishing, comment read/reply/like.",
      required: false,
    },
    {
      key: "jobs",
      name: "CloudHike Jobs",
      configured: status.jobs,
      env: "JOBS_API_URL · JOBS_API_KEY",
      effect: "Scheduled publishing without an open browser.",
      required: false,
    },
    {
      key: "storage",
      name: "CloudHike Storage",
      configured: status.storage,
      env: "S3_ENDPOINT · S3_REGION · S3_BUCKET · keys",
      effect: "Private media bucket with presigned access.",
      required: false,
    },
    {
      key: "email",
      name: "Transactional email",
      configured: status.email,
      env: "EMAIL_API_URL · EMAIL_API_KEY · EMAIL_FROM",
      effect: "Password reset delivery. Without it, resets stay in the outbox.",
      required: false,
    },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        description="Your account, the AI's boundaries, and the infrastructure that is actually connected."
      />

      <div className="grid gap-4 lg:grid-cols-12">
        <section className="lg:col-span-7">
          <SectionHeading title="Integration status" description="Read from the running server environment" />
          <ul className="surface divide-y divide-border">
            {integrations.map((integration) => (
              <li key={integration.key} className="flex items-start gap-3 p-3">
                <span
                  className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md ${
                    integration.configured
                      ? "bg-[var(--success-soft)] text-[var(--success-ink)]"
                      : "bg-[var(--warn-soft)] text-[var(--warn-ink)]"
                  }`}
                >
                  {integration.key === "database" ? (
                    <Database className="size-3.5" aria-hidden />
                  ) : integration.key === "jobs" ? (
                    <Workflow className="size-3.5" aria-hidden />
                  ) : integration.key === "composio" ? (
                    <KeyRound className="size-3.5" aria-hidden />
                  ) : (
                    <ServerCog className="size-3.5" aria-hidden />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-[12.5px] font-medium">{integration.name}</p>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide ${
                        integration.configured
                          ? "bg-[var(--success-soft)] text-[var(--success-ink)]"
                          : "bg-[var(--warn-soft)] text-[var(--warn-ink)]"
                      }`}
                    >
                      {integration.configured ? "Connected" : integration.required ? "Missing" : "Not configured"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                    {integration.effect}
                  </p>
                  <p className="mt-1 font-mono text-[10px] text-muted-foreground/80">{integration.env}</p>
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-3 rounded-lg border border-border bg-card p-3">
            <p className="label-caps mb-1.5">Background job endpoints</p>
            <ul className="space-y-1 font-mono text-[10.5px] text-muted-foreground">
              <li>POST {serverEnv.appUrl}/api/jobs/publish</li>
              <li>POST {serverEnv.appUrl}/api/jobs/dispatch</li>
              <li>POST {serverEnv.appUrl}/api/jobs/callback</li>
            </ul>
            <p className="mt-1.5 text-[10.5px] leading-relaxed text-muted-foreground">
              Schedule the dispatcher every five minutes in CloudHike Jobs (or any cron) with the
              internal bearer token. Requests are signature-verified when they come from CloudHike.
            </p>
          </div>
        </section>

        <aside className="space-y-4 lg:col-span-5">
          <div>
            <SectionHeading title="Preferences" />
            <div className="surface divide-y divide-border">
              {SETTINGS_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="flex items-center gap-3 p-3 transition-colors hover:bg-muted/50"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] font-medium">{link.label}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{link.description}</p>
                  </div>
                  <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              ))}
            </div>
          </div>

          <div className="surface p-3">
            <p className="label-caps">Workspace data</p>
            <dl className="mt-2 grid grid-cols-2 gap-2 text-[11.5px]">
              <div>
                <dt className="text-muted-foreground">Posts</dt>
                <dd className="numeral text-[14px]">{Number(postRows[0]?.value ?? 0)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Connections</dt>
                <dd className="numeral text-[14px]">{Number(connectionRows[0]?.value ?? 0)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Media files</dt>
                <dd className="numeral text-[14px]">{Number(mediaRows[0]?.value ?? 0)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Comments</dt>
                <dd className="numeral text-[14px]">{Number(commentRows[0]?.value ?? 0)}</dd>
              </div>
            </dl>
            <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
              Signed in as {user.email}. Workspace id{" "}
              <span className="font-mono text-[9.5px]">{workspace.id.slice(0, 8)}…</span>. Tenant
              ownership is enforced on every query.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
