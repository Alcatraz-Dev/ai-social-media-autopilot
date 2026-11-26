import type { Metadata } from "next";
import Link from "next/link";
import { requireWorkspace } from "@/lib/session";
import { isAiConfigured } from "@/lib/env";
import { PageHeader } from "@/components/page-header";
import { StudioClient } from "./studio-client";

export const metadata: Metadata = { title: "Content studio" };
export const dynamic = "force-dynamic";

export default async function StudioPage() {
  const { workspace, brand, ai } = await requireWorkspace();

  return (
    <div>
      <PageHeader
        eyebrow="Create"
        title="Content studio"
        description="Brief in, platform-native options out. Everything is editable, and every claim is limited to the business facts you saved."
        actions={
          <Link
            href="/dashboard/settings/ai"
            className="text-[11.5px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
          >
            Brand voice &amp; model
          </Link>
        }
      />
      <StudioClient
        aiConfigured={isAiConfigured}
        defaultPlatform="instagram"
        defaultTone={ai?.defaultTone ?? "Confident"}
        defaultLanguage={ai?.defaultLanguage ?? "English"}
        model={ai?.model ?? ""}
        brandName={brand?.businessName ?? workspace.name}
      />
    </div>
  );
}
