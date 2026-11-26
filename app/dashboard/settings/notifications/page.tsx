import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireWorkspace } from "@/lib/session";
import { publicConfigStatus } from "@/lib/env";
import { PageHeader } from "@/components/page-header";
import { NotificationsForm } from "../settings-forms";

export const metadata: Metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";

export default async function NotificationSettingsPage() {
  const { workspace } = await requireWorkspace();
  const status = publicConfigStatus();

  return (
    <div>
      <Link
        href="/dashboard/settings"
        className="mb-4 inline-flex items-center gap-1.5 text-[12px] text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden /> Settings
      </Link>
      <PageHeader
        eyebrow="Signals"
        title="Notifications"
        description="What deserves your attention. Everything is stored in-app; nothing is invented to look busy."
      />
      <div className="surface max-w-2xl p-4">
        <NotificationsForm
          notifyOnPublish={workspace.notifyOnPublish}
          notifyOnFailure={workspace.notifyOnFailure}
          notifyOnAutomation={workspace.notifyOnAutomation}
          emailConfigured={status.email}
        />
      </div>
    </div>
  );
}
