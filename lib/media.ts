import "server-only";

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
export const ALLOWED_VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"];

export interface PreparedMedia {
  buffer: Buffer;
  mimeType: string;
  kind: "image" | "video";
  width: number | null;
  height: number | null;
  size: number;
}

export class MediaValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MediaValidationError";
  }
}

/** Validates a browser upload and optimises images with Sharp. */
export async function prepareUpload(file: File): Promise<PreparedMedia> {
  const kind: "image" | "video" = file.type.startsWith("video/")
    ? "video"
    : file.type.startsWith("image/")
      ? "image"
      : (() => {
          throw new MediaValidationError("Only images and videos can be uploaded.");
        })();

  if (kind === "image" && !ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new MediaValidationError(`Unsupported image type: ${file.type || "unknown"}.`);
  }
  if (kind === "video" && !ALLOWED_VIDEO_TYPES.includes(file.type)) {
    throw new MediaValidationError(`Unsupported video type: ${file.type || "unknown"}.`);
  }
  if (kind === "image" && file.size > MAX_IMAGE_BYTES) {
    throw new MediaValidationError("Images must be 15 MB or smaller.");
  }
  if (kind === "video" && file.size > MAX_VIDEO_BYTES) {
    throw new MediaValidationError("Videos must be 100 MB or smaller.");
  }

  const input = Buffer.from(await file.arrayBuffer());
  if (kind === "video") {
    return { buffer: input, mimeType: file.type, kind, width: null, height: null, size: input.byteLength };
  }

  try {
    const sharp = (await import("sharp")).default;
    const image = sharp(input, { failOn: "none" }).rotate();
    const metadata = await image.metadata();
    const needsResize = (metadata.width ?? 0) > 2048 || (metadata.height ?? 0) > 2048;
    const pipeline = needsResize
      ? image.resize({ width: 2048, height: 2048, fit: "inside", withoutEnlargement: true })
      : image;

    let optimized: Buffer;
    if (metadata.format === "png") {
      optimized = await pipeline.png({ compressionLevel: 9 }).toBuffer();
    } else if (metadata.format === "webp") {
      optimized = await pipeline.webp({ quality: 88 }).toBuffer();
    } else if (metadata.format === "gif") {
      optimized = input;
    } else {
      optimized = await pipeline.jpeg({ quality: 88, mozjpeg: true }).toBuffer();
    }

    const finalMeta = await sharp(optimized).metadata();
    return {
      buffer: optimized,
      mimeType: file.type,
      kind,
      width: finalMeta.width ?? null,
      height: finalMeta.height ?? null,
      size: optimized.byteLength,
    };
  } catch {
    // Sharp can fail on exotic files; keep the original rather than losing the upload.
    return { buffer: input, mimeType: file.type, kind, width: null, height: null, size: input.byteLength };
  }
}

export function isUploadFile(value: unknown): value is File {
  return typeof value === "object" && value !== null && "arrayBuffer" in value && "size" in value;
}
