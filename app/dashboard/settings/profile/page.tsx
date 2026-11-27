import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireWorkspace } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { ProfileForm } from "../settings-forms";

export const metadata: Metadata = { title: "Profile" };
export const dynamic = "force-dynamic";

export default async function ProfileSettingsPage() {
  const { user, workspace } = await requireWorkspace();

  return (
    <div>
      <Link
        href="/dashboard/settings"
        className="mb-4 inline-flex items-center gap-1.5 text-[12px] text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" aria-hidden /> Settings
      </Link>
      <PageHeader
        eyebrow="Account"
        title="Profile & workspace"
        description="How you appear inside SchedulAl and which timezone the queue uses."
      />
      <div className="surface max-w-2xl p-4">
        <ProfileForm
          name={user.name}
          email={user.email}
          workspaceName={workspace.name}
          timezone={workspace.timezone}
          plan={workspace.plan}
        />
      </div>
    </div>
  );
}
