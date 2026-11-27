import path from "node:path";
import { getObject, storageDriver, verifyMediaKey } from "@/lib/storage";

export const runtime = "nodejs";

const MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
};

/** Serves local-mode objects through an HMAC-signed key. ImageKit serves its own CDN URLs. */
export async function GET(request: Request) {
  if (storageDriver() !== "local") {
    return new Response("Use the signed storage URL.", { status: 404 });
  }

  const url = new URL(request.url);
  const key = url.searchParams.get("key");
  const token = url.searchParams.get("token");

  if (!key || !token || key.includes("..") || !verifyMediaKey(key, token)) {
    return new Response("Invalid or expired media link.", { status: 403 });
  }

  try {
    const bytes = await getObject({ key, driver: "local" });
    const contentType = MIME_BY_EXT[path.extname(key).toLowerCase()] ?? "application/octet-stream";
    return new Response(new Uint8Array(bytes), {
      headers: {
        "content-type": contentType,
        "cache-control": "private, max-age=3600",
        "content-length": String(bytes.byteLength),
      },
    });
  } catch {
    return new Response("Object not found.", { status: 404 });
  }
}
