import "server-only";

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { isStorageConfigured, serverEnv } from "@/lib/env";
import { IntegrationNotConfiguredError } from "@/lib/ai";

const LOCAL_ROOT = path.join(process.cwd(), ".data", "uploads");

export interface StoredObject {
  key: string;
  driver: "s3" | "local";
}

export type StorageDriver = "s3" | "local";

export function storageDriver(): StorageDriver {
  return isStorageConfigured ? "s3" : "local";
}

async function s3Client() {
  const { S3Client } = await import("@aws-sdk/client-s3");
  return new S3Client({
    endpoint: serverEnv.storage.endpoint,
    region: serverEnv.storage.region ?? "auto",
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    credentials: {
      accessKeyId: serverEnv.storage.accessKeyId!,
      secretAccessKey: serverEnv.storage.secretAccessKey!,
    },
  });
}

export async function putObject(params: {
  key: string;
  body: Buffer;
  contentType: string;
}): Promise<StoredObject> {
  if (isStorageConfigured) {
    const { PutObjectCommand } = await import("@aws-sdk/client-s3");
    const client = await s3Client();
    await client.send(
      new PutObjectCommand({
        Bucket: serverEnv.storage.bucket!,
        Key: params.key,
        Body: params.body,
        ContentType: params.contentType,
      }),
    );
    return { key: params.key, driver: "s3" };
  }

  const target = path.join(LOCAL_ROOT, params.key);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, params.body);
  return { key: params.key, driver: "local" };
}

export async function getObject(key: string): Promise<Buffer> {
  if (isStorageConfigured) {
    const { GetObjectCommand } = await import("@aws-sdk/client-s3");
    const client = await s3Client();
    const response = await client.send(
      new GetObjectCommand({ Bucket: serverEnv.storage.bucket!, Key: key }),
    );
    const bytes = await response.Body?.transformToByteArray();
    if (!bytes) throw new Error("Stored object had no body.");
    return Buffer.from(bytes);
  }

  if (key.includes("..")) throw new Error("Invalid storage key.");
  return readFile(path.join(LOCAL_ROOT, key));
}

export async function deleteObject(key: string, driver: StorageDriver): Promise<void> {
  if (driver === "s3" && isStorageConfigured) {
    const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
    const client = await s3Client();
    await client.send(new DeleteObjectCommand({ Bucket: serverEnv.storage.bucket!, Key: key }));
    return;
  }
  if (key.includes("..")) return;
  await unlink(path.join(LOCAL_ROOT, key)).catch(() => undefined);
}

/** Short-lived signed URL for a stored object. */
export async function signedObjectUrl(key: string, driver: StorageDriver): Promise<string> {
  if (driver === "s3" && isStorageConfigured) {
    const { GetObjectCommand } = await import("@aws-sdk/client-s3");
    const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");
    const client = await s3Client();
    return getSignedUrl(client, new GetObjectCommand({ Bucket: serverEnv.storage.bucket!, Key: key }), {
      expiresIn: 60 * 60 * 6,
    });
  }

  const token = signMediaKey(key);
  return `${serverEnv.appUrl}/api/media/object?key=${encodeURIComponent(key)}&token=${token}`;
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

export function requireStorage(): void {
  if (!isStorageConfigured && serverEnv.isProduction) {
    throw new IntegrationNotConfiguredError(
      "storage",
      "Media storage is not configured. Add the S3_* variables for CloudHike Storage.",
    );
  }
}
