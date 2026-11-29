import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { studioProjects } from "@/db/schema";
import { requireWorkspace } from "@/lib/session";
import { isAiConfigured } from "@/lib/env";
import { listWorkspaceMedia } from "@/lib/media-library";
import { videoDocumentSchema } from "@/lib/studio/types";
import { VideoEditor } from "@/components/studio/video-editor";

export const metadata: Metadata = { title: "Video studio" };
export const dynamic = "force-dynamic";

export default async function VideoStudioEditorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { workspace, brand } = await requireWorkspace();

  const [project] = await db
    .select()
    .from(studioProjects)
    .where(and(eq(studioProjects.id, id), eq(studioProjects.workspaceId, workspace.id)))
    .limit(1);

  if (!project || project.kind !== "video") notFound();

  const parsed = videoDocumentSchema.safeParse(project.document);
  if (!parsed.success) notFound();

  const media = await listWorkspaceMedia(workspace.id, { limit: 60 });

  return (
    <VideoEditor
      project={{ id: project.id, name: project.name, document: parsed.data }}
      media={media}
      aiConfigured={isAiConfigured}
      businessName={brand?.businessName || workspace.name}
    />
  );
}
