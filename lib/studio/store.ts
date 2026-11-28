import "server-only";

import { db } from "@/db";
import { mediaAssets } from "@/db/schema";
import { buildStorageKey, putObject, signedObjectUrl } from "@/lib/storage";

export interface StoreExportInput {
  workspaceId: string;
  buffer: Buffer;
  filename: string;
  mimeType: string;
  kind: "image" | "video";
  width: number | null;
  height: number | null;
  durationSeconds?: number | null;
}

/**
 * An export is stored with the existing storage driver and recorded as a normal
 * media asset, so the composer, platform validation and publishing pipeline
 * treat it exactly like an upload.
 */
export async function storeExport(input: StoreExportInput) {
  const key = buildStorageKey(input.workspaceId, input.filename, input.mimeType);
  const stored = await putObject({
    key,
    body: input.buffer,
    contentType: input.mimeType,
    workspaceId: input.workspaceId,
  });

  const [asset] = await db
    .insert(mediaAssets)
    .values({
      workspaceId: input.workspaceId,
      storageKey: stored.key,
      storageDriver: stored.driver,
      storageFileId: stored.fileId,
      storageUrl: stored.url,
      filename: input.filename.slice(0, 180),
      mimeType: input.mimeType,
      kind: input.kind,
      size: input.buffer.byteLength,
      width: input.width,
      height: input.height,
      durationSeconds: input.durationSeconds ? Math.round(input.durationSeconds) : null,
    })
    .returning();

  const url = await signedObjectUrl({
    key: asset.storageKey,
    driver: asset.storageDriver,
    url: asset.storageUrl,
    fileId: asset.storageFileId,
  });

  return {
    id: asset.id,
    filename: asset.filename,
    mimeType: asset.mimeType,
    kind: asset.kind,
    size: asset.size,
    width: asset.width,
    height: asset.height,
    url,
  };
}
