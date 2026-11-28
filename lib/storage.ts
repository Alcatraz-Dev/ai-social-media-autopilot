import "server-only";

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { isStorageConfigured, serverEnv } from "@/lib/env";
import { IntegrationNotConfiguredError } from "@/lib/ai";

const LOCAL_ROOT = path.join(process.cwd(), ".data", "uploads");

export type StorageDriver = "imagekit" | "local";

export interface MediaRef {
  key: string;
  driver: StorageDriver | string;
  /** Absolute CDN URL; ImageKit returns one on upload. */
  url?: string | null;
  /** Provider file id, needed to delete from ImageKit. */
  fileId?: string | null;
}

export interface StoredObject {
  key: string;
  driver: StorageDriver;
  url: string | null;
  fileId: string | null;
}

export function storageDriver(): StorageDriver {
  return isStorageConfigured ? "imagekit" : "local";
}

async function imageKitClient() {
  const { default: ImageKit } = await import("imagekit");
  return new ImageKit({
    publicKey: serverEnv.storage.publicKey!,
    privateKey: serverEnv.storage.privateKey!,
    urlEndpoint: serverEnv.storage.urlEndpoint!,
  });
}

/**
 * ImageKit's media library wants a folder per workspace so the dashboard stays
 * readable and cleanup is scoped.
 */
export async function putObject(params: {
  key: string;
  body: Buffer;
  contentType: string;
  workspaceId?: string;
}): Promise<StoredObject> {
  if (isStorageConfigured) {
    const ik = await imageKitClient();
    const fileName = path.basename(params.key);
    const uploaded = await ik.upload({
      file: params.body,
      fileName,
      folder: params.workspaceId ? `/socialiq/${params.workspaceId}` : "/socialiq",
      useUniqueFileName: true,
    });
    return {
      key: uploaded.filePath ?? params.key,
      driver: "imagekit",
      url: uploaded.url ?? null,
      fileId: uploaded.fileId ?? null,
    };
  }

  const target = path.join(LOCAL_ROOT, params.key);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, params.body);
  return { key: params.key, driver: "local", url: null, fileId: null };
}

export async function getObject(ref: MediaRef): Promise<Buffer> {
  if (ref.driver === "imagekit" && ref.url) {
    const response = await fetch(ref.url, { cache: "no-store" });
    if (!response.ok) throw new Error(`ImageKit returned ${response.status} for the asset.`);
    return Buffer.from(await response.arrayBuffer());
  }

  const key = ref.key;
  if (key.includes("..")) throw new Error("Invalid storage key.");
  return readFile(path.join(LOCAL_ROOT, key));
}

export async function deleteObject(ref: MediaRef): Promise<void> {
  if (ref.driver === "imagekit" && isStorageConfigured) {
    if (!ref.fileId) return;
    const ik = await imageKitClient();
    await ik.deleteFile(ref.fileId).catch(() => undefined);
    return;
  }
  if (ref.key.includes("..")) return;
  await unlink(path.join(LOCAL_ROOT, ref.key)).catch(() => undefined);
}

/**
 * Origin-agnostic URL for rendering an asset in the app. Local storage is served
 * by this deployment, so a relative path works on whatever host the page is
 * actually open on (localhost, a preview URL, or the pinned APP_URL).
 */
export function displayMediaUrl(ref: MediaRef): string {
  if (ref.driver === "imagekit" && ref.url) return ref.url;
  const token = signMediaKey(ref.key);
  return `/api/media/object?key=${encodeURIComponent(ref.key)}&token=${token}`;
}

/**
 * Absolute CDN URL for a stored asset. Publishing APIs fetch media themselves,
 * so anything sent to a network must be absolute.
 */
export function mediaUrl(ref: MediaRef): string {
  if (ref.driver === "imagekit" && ref.url) return ref.url;
  return `${serverEnv.appUrl}${displayMediaUrl(ref)}`;
}

export function safeExtension(filename: string, mimeType: string): string {
  const fromName = path.extname(filename).toLowerCase().replace(/[^.a-z0-9]/g, "");
  if (fromName && fromName.length <= 6) return fromName;
  const map: Record<string, string> = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "video/mp4": ".mp4",
    "video/quicktime": ".mov",
    "video/webm": ".webm",
  };
  return map[mimeType] ?? "";
}

export function buildStorageKey(workspaceId: string, filename: string, mimeType: string): string {
  const ext = safeExtension(filename, mimeType);
  return `${workspaceId}/${new Date().toISOString().slice(0, 7)}/${randomUUID()}${ext}`;
}

/** HMAC token so local-mode media links cannot be enumerated. */
export function signMediaKey(key: string): string {
  const secret = serverEnv.jobSecret ?? "socialiq-local-media";
  return createHmac("sha256", secret).update(key).digest("hex").slice(0, 32);
}

export function verifyMediaKey(key: string, token: string): boolean {
  const expected = signMediaKey(key);
  if (expected.length !== token.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(token));
}

export async function signedObjectUrl(ref: MediaRef): Promise<string> {
  return mediaUrl(ref);
}

export function requireStorage(): void {
  if (!isStorageConfigured && serverEnv.isProduction) {
    throw new IntegrationNotConfiguredError(
      "storage",
      "Media storage is not configured. Add IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY and IMAGEKIT_URL_ENDPOINT.",
    );
  }
}
