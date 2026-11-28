import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { studioProjects } from "@/db/schema";
import { requireWorkspace } from "@/lib/session";
import { listWorkspaceMedia } from "@/lib/media-library";
import { imageDocumentSchema } from "@/lib/studio/types";
import { ImageEditor } from "@/components/studio/image-editor";

export const metadata: Metadata = { title: "Post studio" };
export const dynamic = "force-dynamic";

export default async function PostStudioEditorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { workspace, brand, user } = await requireWorkspace();

  const [project] = await db
    .select()
    .from(studioProjects)
    .where(and(eq(studioProjects.id, id), eq(studioProjects.workspaceId, workspace.id)))
    .limit(1);

  if (!project || project.kind !== "image") notFound();

  const parsed = imageDocumentSchema.safeParse(project.document);
  if (!parsed.success) notFound();

  const media = await listWorkspaceMedia(workspace.id, { limit: 60 });

  return (
    <ImageEditor
      project={{ id: project.id, name: project.name, document: parsed.data }}
      media={media}
      businessName={brand?.businessName || user.name || workspace.name}
    />
  );
}
