import "server-only";

import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { mediaAssets } from "@/db/schema";
import { getObject } from "@/lib/storage";

export interface LoadedAsset {
  id: string;
  buffer: Buffer;
  mimeType: string;
  filename: string;
  kind: string;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
}

/**
 * Reads a workspace's media through the existing storage driver. The studio
 * never copies files into a second store: exports land back in media_assets.
 */
export async function loadStudioAsset(
  workspaceId: string,
  mediaId: string,
): Promise<LoadedAsset | null> {
  const [asset] = await db
    .select()
    .from(mediaAssets)
    .where(and(eq(mediaAssets.id, mediaId), eq(mediaAssets.workspaceId, workspaceId)))
    .limit(1);
  if (!asset) return null;

  const buffer = await getObject({
    key: asset.storageKey,
    driver: asset.storageDriver,
    url: asset.storageUrl,
    fileId: asset.storageFileId,
  });

  return {
    id: asset.id,
    buffer,
    mimeType: asset.mimeType,
    filename: asset.filename,
    kind: asset.kind,
    width: asset.width,
    height: asset.height,
    durationSeconds: asset.durationSeconds,
  };
}
