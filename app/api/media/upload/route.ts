import { db } from "@/db";
import { mediaAssets } from "@/db/schema";
import { ensureWorkspace, getCurrentUser } from "@/lib/session";
import { prepareUpload, isUploadFile, MediaValidationError } from "@/lib/media";
import { buildStorageKey, deleteObject, putObject, signedObjectUrl } from "@/lib/storage";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return Response.json({ error: "Not signed in." }, { status: 401 });
  }

  const workspace = await ensureWorkspace(currentUser);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "Expected a multipart upload." }, { status: 400 });
  }

  const file = form.get("file");
  if (!isUploadFile(file) || file.size === 0) {
    return Response.json({ error: "No file received." }, { status: 400 });
  }

  let prepared;
  try {
    prepared = await prepareUpload(file);
  } catch (error) {
    const message = error instanceof MediaValidationError ? error.message : "That file could not be read.";
    return Response.json({ error: message }, { status: 400 });
  }

  const key = buildStorageKey(workspace.id, file.name, prepared.mimeType);
  let stored;
  try {
    stored = await putObject({
      key,
      body: prepared.buffer,
      contentType: prepared.mimeType,
      workspaceId: workspace.id,
    });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? `Storage rejected the upload: ${error.message}`
            : "Storage rejected the upload.",
      },
      { status: 502 },
    );
  }

  try {
    const [asset] = await db
      .insert(mediaAssets)
      .values({
        workspaceId: workspace.id,
        storageKey: stored.key,
        storageDriver: stored.driver,
        storageFileId: stored.fileId,
        storageUrl: stored.url,
        filename: file.name.slice(0, 180),
        mimeType: prepared.mimeType,
        kind: prepared.kind,
        size: prepared.size,
        width: prepared.width,
        height: prepared.height,
      })
      .returning();

    const url = await signedObjectUrl({
      key: asset.storageKey,
      driver: asset.storageDriver,
      url: asset.storageUrl,
      fileId: asset.storageFileId,
    });
    return Response.json({
      asset: {
        id: asset.id,
        filename: asset.filename,
        mimeType: asset.mimeType,
        kind: asset.kind,
        size: asset.size,
        width: asset.width,
        height: asset.height,
        url,
      },
    });
  } catch (error) {
    await deleteObject({
      key: stored.key,
      driver: stored.driver,
      url: stored.url,
      fileId: stored.fileId,
    });
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not record the upload." },
      { status: 500 },
    );
  }
}
