"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { mediaAssets, studioProjects } from "@/db/schema";
import { displayMediaUrl } from "@/lib/storage";
import { requireWorkspace } from "@/lib/session";
import { isAiConfigured } from "@/lib/env";
import { loadBrand, resolveModel } from "@/lib/ai";
import { generateAdConcepts, planVideoEdit, type AdConcept, type EditPlan } from "@/lib/studio/ai";
import { buildAdDocument } from "@/lib/studio/compose";
import {
  imageDocumentSchema,
  newId,
  studioDocumentSchema,
  type StudioDocument,
} from "@/lib/studio/types";
import { reviewToken } from "@/lib/review-links";

const createSchema = z.object({
  kind: z.enum(["image", "video"]),
  name: z.string().trim().max(120).default("Untitled"),
  source: z.enum(["studio", "ad-creator", "template"]).default("studio"),
  document: studioDocumentSchema,
});

export type StudioActionResult =
  | { ok: true; id: string }
  | { ok: false; error: string; needsConfig?: boolean };

export async function createStudioProject(input: unknown): Promise<StudioActionResult> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That project could not be created." };
  const { user, workspace } = await requireWorkspace();

  const [row] = await db
    .insert(studioProjects)
    .values({
      workspaceId: workspace.id,
      authorId: user.id,
      kind: parsed.data.kind,
      name: parsed.data.name || "Untitled",
      source: parsed.data.source,
      document: parsed.data.document,
    })
    .returning({ id: studioProjects.id });

  revalidatePath("/dashboard/video-studio");
  revalidatePath("/dashboard/post-studio");
  return { ok: true, id: row.id };
}

const carouselSetSchema = z.object({
  name: z.string().trim().max(120).default("Carousel"),
  slides: z
    .array(
      z.object({
        label: z.string().max(40).default(""),
        document: imageDocumentSchema,
      }),
    )
    .min(2)
    .max(12),
});

export type CarouselSetResult =
  | { ok: true; ids: string[]; setId: string }
  | { ok: false; error: string };

/**
 * A carousel set is five ordinary projects that know about each other. They are
 * created in one action so the ids exists in a single round trip, then each
 * document is stamped with the set membership: index, total and sibling ids.
 */
export async function createCarouselSet(input: unknown): Promise<CarouselSetResult> {
  const parsed = carouselSetSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That set could not be created." };
  const { user, workspace } = await requireWorkspace();

  const setId = newId("set");
  const ids: string[] = [];
  for (const [index, slide] of parsed.data.slides.entries()) {
    const [row] = await db
      .insert(studioProjects)
      .values({
        workspaceId: workspace.id,
        authorId: user.id,
        kind: "image",
        name: `${parsed.data.name} · ${slide.label || `Slide ${index + 1}`}`.slice(0, 120),
        source: "template",
        document: slide.document,
      })
      .returning({ id: studioProjects.id });
    ids.push(row.id);
  }

  await Promise.all(
    ids.map((id, index) =>
      db
        .update(studioProjects)
        .set({
          document: {
            ...parsed.data.slides[index].document,
            set: {
              id: setId,
              index,
              total: ids.length,
              ids,
              label: parsed.data.slides[index].label,
            },
          },
        })
        .where(and(eq(studioProjects.id, id), eq(studioProjects.workspaceId, workspace.id))),
    ),
  );

  revalidatePath("/dashboard/post-studio");
  return { ok: true, ids, setId };
}

/** Signed, expiring, read-only link to a project and its set. */
export async function createReviewLink(
  projectId: string,
): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  const { workspace } = await requireWorkspace();
  const [project] = await db
    .select({ id: studioProjects.id })
    .from(studioProjects)
    .where(and(eq(studioProjects.id, projectId), eq(studioProjects.workspaceId, workspace.id)))
    .limit(1);
  if (!project) return { ok: false, error: "That project no longer exists." };

  const token = reviewToken(projectId);
  if (!token) {
    return { ok: false, error: "Set INTERNAL_JOB_SECRET to create review links." };
  }
  return { ok: true, path: `/review/${projectId}?t=${encodeURIComponent(token)}` };
}

export async function saveStudioProject(
  id: string,
  document: unknown,
  name?: string,
): Promise<{ ok: true; savedAt: string } | { ok: false; error: string }> {
  const parsed = studioDocumentSchema.safeParse(document);
  if (!parsed.success) return { ok: false, error: "The composition is not valid." };
  const { workspace } = await requireWorkspace();

  const [row] = await db
    .update(studioProjects)
    .set({
      document: parsed.data,
      updatedAt: new Date(),
      ...(name ? { name: name.slice(0, 120) } : {}),
    })
    .where(and(eq(studioProjects.id, id), eq(studioProjects.workspaceId, workspace.id)))
    .returning({ updatedAt: studioProjects.updatedAt });

  if (!row) return { ok: false, error: "That project no longer exists." };
  revalidatePath(`/dashboard/${parsed.data.kind === "video" ? "video-studio" : "post-studio"}/${id}`);
  return { ok: true, savedAt: row.updatedAt.toISOString() };
}

export async function deleteStudioProject(id: string) {
  const { workspace } = await requireWorkspace();
  await db
    .delete(studioProjects)
    .where(and(eq(studioProjects.id, id), eq(studioProjects.workspaceId, workspace.id)));
  revalidatePath("/dashboard/video-studio");
  revalidatePath("/dashboard/post-studio");
}

export async function duplicateStudioProject(id: string): Promise<StudioActionResult> {
  const { user, workspace } = await requireWorkspace();
  const [project] = await db
    .select()
    .from(studioProjects)
    .where(and(eq(studioProjects.id, id), eq(studioProjects.workspaceId, workspace.id)))
    .limit(1);
  if (!project) return { ok: false, error: "That project no longer exists." };

  const [row] = await db
    .insert(studioProjects)
    .values({
      workspaceId: workspace.id,
      authorId: user.id,
      kind: project.kind,
      name: `${project.name} copy`.slice(0, 120),
      source: "studio",
      document: project.document,
    })
    .returning({ id: studioProjects.id });
  return { ok: true, id: row.id };
}

export async function listStudioProjects(kind: "image" | "video") {
  const { workspace } = await requireWorkspace();
  const rows = await db
    .select({
      id: studioProjects.id,
      name: studioProjects.name,
      kind: studioProjects.kind,
      source: studioProjects.source,
      updatedAt: studioProjects.updatedAt,
      document: studioProjects.document,
      exportKey: mediaAssets.storageKey,
      exportDriver: mediaAssets.storageDriver,
      exportUrl: mediaAssets.storageUrl,
      exportFileId: mediaAssets.storageFileId,
      exportKind: mediaAssets.kind,
    })
    .from(studioProjects)
    .leftJoin(mediaAssets, eq(studioProjects.lastExportId, mediaAssets.id))
    .where(and(eq(studioProjects.workspaceId, workspace.id), eq(studioProjects.kind, kind)))
    .orderBy(desc(studioProjects.updatedAt))
    .limit(24);

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    kind: row.kind,
    source: row.source,
    updatedAt: row.updatedAt.toISOString(),
    document: row.document,
    // The last completed render: an image for graphics, the MP4 itself for
    // video (the grid previews it on hover). Null until the first export.
    previewUrl: row.exportKey
      ? displayMediaUrl({
          key: row.exportKey,
          driver: row.exportDriver ?? "local",
          url: row.exportUrl,
          fileId: row.exportFileId,
        })
      : null,
    previewKind: row.exportKey ? (row.exportKind ?? null) : null,
  }));
}

/* ------------------------------------------------------------------ *
 * AI
 * ------------------------------------------------------------------ */

export type PlanResult =
  | { ok: true; plan: EditPlan; engine: "ai" }
  | { ok: false; error: string; needsConfig?: boolean };

export async function requestEditPlan(input: {
  brief: string;
  duration: number;
  hasVideo: boolean;
  platform: string;
}): Promise<PlanResult> {
  const brief = input.brief.trim();
  if (brief.length < 4) return { ok: false, error: "Describe the edit you want first." };
  if (!isAiConfigured) {
    return {
      ok: false,
      needsConfig: true,
      error:
        "AI is not configured for this deployment (AI_BASE_URL / AI_API_KEY). The editor works without it.",
    };
  }

  const { workspace, ai } = await requireWorkspace();
  try {
    const model = await resolveModel(ai?.model);
    const plan = await planVideoEdit({
      workspaceId: workspace.id,
      brief,
      duration: input.duration,
      hasVideo: input.hasVideo,
      platform: input.platform,
      model,
    });
    return { ok: true, plan, engine: "ai" };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "The AI could not plan this edit.",
    };
  }
}

export type ConceptResult =
  | { ok: true; concepts: AdConcept[]; model: string }
  | { ok: false; error: string; needsConfig?: boolean };

export async function requestAdConcepts(input: {
  product: string;
  audience: string;
  objective: string;
  platform: string;
  format: "video" | "image";
  tone: string;
}): Promise<ConceptResult> {
  if (!isAiConfigured) {
    return {
      ok: false,
      needsConfig: true,
      error: "AI is not configured (AI_BASE_URL / AI_API_KEY). You can still build a blank ad composition.",
    };
  }
  if (input.product.trim().length < 4) {
    return { ok: false, error: "Describe the product or offer first." };
  }

  const { workspace } = await requireWorkspace();
  try {
    const brand = await loadBrand(workspace.id);
    const result = await generateAdConcepts({
      workspaceId: workspace.id,
      product: input.product,
      audience: input.audience,
      objective: input.objective,
      platform: input.platform,
      format: input.format,
      tone: input.tone,
      brand,
    });
    return { ok: true, concepts: result.concepts, model: result.model };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "The AI could not produce concepts.",
    };
  }
}

export async function buildAdProject(input: {
  concept: AdConcept;
  kind: "video" | "image";
  platform: string;
  canvas: { width: number; height: number; background: string };
  productMediaId?: string | null;
  productSrc?: string | null;
}): Promise<StudioActionResult> {
  const { user, workspace } = await requireWorkspace();
  const document: StudioDocument = buildAdDocument({
    kind: input.kind,
    concept: input.concept,
    canvas: input.canvas,
    productMediaId: input.productMediaId ?? null,
    productSrc: input.productSrc ?? null,
  });

  const [row] = await db
    .insert(studioProjects)
    .values({
      workspaceId: workspace.id,
      authorId: user.id,
      kind: input.kind,
      name: input.concept.name.slice(0, 120) || "Ad composition",
      source: "ad-creator",
      document,
    })
    .returning({ id: studioProjects.id });

  revalidatePath("/dashboard/video-studio");
  revalidatePath("/dashboard/post-studio");
  return { ok: true, id: row.id };
}
