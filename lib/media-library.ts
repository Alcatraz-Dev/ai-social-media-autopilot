import "server-only";

import { and, desc, eq, ilike } from "drizzle-orm";
import { db } from "@/db";
import { mediaAssets } from "@/db/schema";
import { deleteObject, signedObjectUrl } from "@/lib/storage";

export interface SerializedMedia {
  id: string;
  filename: string;
  mimeType: string;
  kind: string;
  size: number;
  width: number | null;
  height: number | null;
  url: string;
  createdAt: string;
}

export async function listWorkspaceMedia(
  workspaceId: string,
  options: { search?: string; limit?: number } = {},
): Promise<SerializedMedia[]> {
  const rows = await db
    .select()
    .from(mediaAssets)
    .where(
      options.search
        ? and(
            eq(mediaAssets.workspaceId, workspaceId),
            ilike(mediaAssets.filename, `%${options.search}%`),
          )
        : eq(mediaAssets.workspaceId, workspaceId),
    )
    .orderBy(desc(mediaAssets.createdAt))
    .limit(options.limit ?? 60);

  return Promise.all(
    rows.map(async (asset) => ({
      id: asset.id,
      filename: asset.filename,
      mimeType: asset.mimeType,
      kind: asset.kind,
      size: asset.size,
      width: asset.width,
      height: asset.height,
      url: await signedObjectUrl({
        key: asset.storageKey,
        driver: asset.storageDriver,
        url: asset.storageUrl,
        fileId: asset.storageFileId,
      }),
      createdAt: asset.createdAt.toISOString(),
    })),
  );
}

export async function removeMediaAsset(id: string, workspaceId: string) {
  const [asset] = await db
    .select()
    .from(mediaAssets)
    .where(and(eq(mediaAssets.id, id), eq(mediaAssets.workspaceId, workspaceId)))
    .limit(1);

  if (!asset) return false;

  await db.delete(mediaAssets).where(eq(mediaAssets.id, asset.id));
  await deleteObject({
    key: asset.storageKey,
    driver: asset.storageDriver,
    url: asset.storageUrl,
    fileId: asset.storageFileId,
  }).catch(() => undefined);
  return true;
}
