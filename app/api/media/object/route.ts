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
    const total = bytes.byteLength;
    const base = {
      "content-type": contentType,
      "cache-control": "private, max-age=3600",
      "accept-ranges": "bytes",
    };

    // Range support is what lets a <video> stream a preview (and seek) instead
    // of downloading the whole export before the first frame appears.
    const range = request.headers.get("range");
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
      if (match) {
        const [, rawStart, rawEnd] = match;
        let start = rawStart ? Number(rawStart) : NaN;
        let end = rawEnd ? Number(rawEnd) : NaN;
        if (Number.isNaN(start) && Number.isNaN(end)) {
          // Unparseable range: fall through to the full response.
        } else {
          if (Number.isNaN(start)) {
            // Suffix range: the last N bytes.
            start = Math.max(0, total - end);
            end = total - 1;
          } else if (Number.isNaN(end)) {
            end = total - 1;
          }
          end = Math.min(end, total - 1);
          if (start > end || start >= total) {
            return new Response(null, {
              status: 416,
              headers: { ...base, "content-range": `bytes */${total}` },
            });
          }
          const chunk = bytes.subarray(start, end + 1);
          return new Response(new Uint8Array(chunk), {
            status: 206,
            headers: {
              ...base,
              "content-length": String(chunk.byteLength),
              "content-range": `bytes ${start}-${end}/${total}`,
            },
          });
        }
      }
    }

    return new Response(new Uint8Array(bytes), {
      headers: { ...base, "content-length": String(total) },
    });
  } catch {
    return new Response("Object not found.", { status: 404 });
  }
}
