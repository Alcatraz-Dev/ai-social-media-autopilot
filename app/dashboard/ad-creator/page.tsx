import type { Metadata } from "next";
import { requireWorkspace } from "@/lib/session";
import { isAiConfigured } from "@/lib/env";
import { listWorkspaceMedia } from "@/lib/media-library";
import { PageHeader } from "@/components/page-header";
import { AdCreatorClient } from "./ad-creator-client";

export const metadata: Metadata = { title: "AI ad creator" };
export const dynamic = "force-dynamic";

export default async function AdCreatorPage() {
  const { workspace, brand, user, ai } = await requireWorkspace();
  const media = await listWorkspaceMedia(workspace.id, { limit: 24 });

  return (
    <div>
      <PageHeader
        eyebrow="Create"
        title="AI ad creator"
        description="Brief in, concepts out. Scripts, storyboards and overlay copy come from your AI provider; the composition is assembled from your own media and stays fully editable."
      />
      <AdCreatorClient
        media={media}
        aiConfigured={isAiConfigured}
        defaultTone={ai?.defaultTone ?? "Confident"}
        brandName={brand?.businessName || user.name || workspace.name}
      />
    </div>
  );
}
