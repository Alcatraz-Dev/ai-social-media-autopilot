import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { studioProjects } from "@/db/schema";
import { ensureWorkspace, getCurrentUser } from "@/lib/session";
import { loadStudioAsset } from "@/lib/studio/assets";
import { createJob, getJob, updateJob } from "@/lib/studio/jobs";
import { DEFAULT_IMAGE_SETTINGS, renderImageDocument } from "@/lib/studio/render-image";
import { renderVideoDocument } from "@/lib/studio/render-video";
import { storeExport } from "@/lib/studio/store";
import { studioDocumentSchema } from "@/lib/studio/types";
import type { SvgAsset } from "@/lib/studio/svg";

export const runtime = "nodejs";
export const maxDuration = 300;

const bodySchema = z.object({
  document: studioDocumentSchema,
  projectId: z.string().uuid().nullish(),
  settings: z
    .object({
      format: z.enum(["png", "jpeg"]).optional(),
      quality: z.number().min(50).max(100).optional(),
      scale: z.number().min(0.25).max(2).optional(),
      fps: z.number().min(12).max(60).optional(),
      crf: z.number().min(16).max(30).optional(),
    })
    .optional(),
});

export async function POST(request: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) return Response.json({ error: "Not signed in." }, { status: 401 });
  const workspace = await ensureWorkspace(currentUser);

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "That composition could not be read." }, { status: 400 });
  }
  const { document, projectId, settings } = parsed.data;

  const assets = new Map<string, SvgAsset>();
  const ids = new Set(
    (document.kind === "image" ? document.elements : document.clips)
      .map((item) => item.mediaId)
      .filter(Boolean) as string[],
  );
  for (const id of ids) {
    const loaded = await loadStudioAsset(workspace.id, id);
    if (loaded) assets.set(id, { buffer: loaded.buffer, mimeType: loaded.mimeType });
  }

  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");

  if (document.kind === "image") {
    try {
      const rendered = await renderImageDocument(document, assets, {
        ...DEFAULT_IMAGE_SETTINGS,
        format: settings?.format ?? DEFAULT_IMAGE_SETTINGS.format,
        quality: settings?.quality ?? DEFAULT_IMAGE_SETTINGS.quality,
        scale: settings?.scale ?? 1,
      });
      const asset = await storeExport({
        workspaceId: workspace.id,
        buffer: rendered.buffer,
        filename: `studio-image-${stamp}.${rendered.extension}`,
        mimeType: rendered.mimeType,
        kind: "image",
        width: rendered.width,
        height: rendered.height,
      });
      if (projectId) {
        await db
          .update(studioProjects)
          .set({ lastExportId: asset.id, updatedAt: new Date() })
          .where(and(eq(studioProjects.id, projectId), eq(studioProjects.workspaceId, workspace.id)));
      }
      return Response.json({ ok: true, asset });
    } catch (error) {
      return Response.json(
        { error: error instanceof Error ? error.message : "The image could not be rendered." },
        { status: 500 },
      );
    }
  }

  const job = createJob(workspace.id);
  updateJob(job.id, { status: "running" });

  // The render runs after the response so the client can poll real progress.
  void (async () => {
    try {
      const rendered = await renderVideoDocument({
        doc: document,
        settings: {
          width: document.canvas.width,
          height: document.canvas.height,
          fps: settings?.fps ?? 30,
          crf: settings?.crf ?? 21,
        },
        loadMedia: async (mediaId) => {
          const loaded = await loadStudioAsset(workspace.id, mediaId);
          return loaded ? { buffer: loaded.buffer, mimeType: loaded.mimeType } : null;
        },
        onProgress: (value) => updateJob(job.id, { progress: value }),
      });
      const asset = await storeExport({
        workspaceId: workspace.id,
        buffer: rendered.buffer,
        filename: `studio-video-${stamp}.mp4`,
        mimeType: "video/mp4",
        kind: "video",
        width: rendered.width,
        height: rendered.height,
        durationSeconds: rendered.duration,
      });
      if (projectId) {
        await db
          .update(studioProjects)
          .set({ lastExportId: asset.id, updatedAt: new Date() })
          .where(and(eq(studioProjects.id, projectId), eq(studioProjects.workspaceId, workspace.id)));
      }
      updateJob(job.id, {
        status: "done",
        progress: 1,
        mediaId: asset.id,
        url: asset.url,
        width: rendered.width,
        height: rendered.height,
      });
    } catch (error) {
      updateJob(job.id, {
        status: "error",
        error: error instanceof Error ? error.message : "The video could not be rendered.",
      });
    }
  })();

  return Response.json({ ok: true, jobId: job.id });
}

export async function GET(request: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) return Response.json({ error: "Not signed in." }, { status: 401 });
  const workspace = await ensureWorkspace(currentUser);

  const id = new URL(request.url).searchParams.get("job");
  if (!id) return Response.json({ error: "Missing job id." }, { status: 400 });
  const job = getJob(id, workspace.id);
  if (!job) {
    return Response.json(
      { error: "That export is no longer available in this session. Export again." },
      { status: 404 },
    );
  }
  return Response.json({
    status: job.status,
    progress: job.progress,
    mediaId: job.mediaId ?? null,
    url: job.url ?? null,
    error: job.error ?? null,
  });
}
