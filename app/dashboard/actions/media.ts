"use server";

import { revalidatePath } from "next/cache";
import { requireWorkspace } from "@/lib/session";
import { removeMediaAsset } from "@/lib/media-library";

export async function deleteMedia(formData: FormData) {
  const id = String(formData.get("mediaId") ?? "");
  const { workspace } = await requireWorkspace();
  await removeMediaAsset(id, workspace.id);
  revalidatePath("/dashboard/media");
  revalidatePath("/dashboard/publisher");
}

/** Programmatic delete so the studio panels can remove a file without a form. */
export async function deleteMediaAsset(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!id) return { ok: false, error: "That file could not be found." };
  const { workspace } = await requireWorkspace();
  const removed = await removeMediaAsset(id, workspace.id);
  if (!removed) return { ok: false, error: "That file no longer exists." };
  revalidatePath("/dashboard/media");
  revalidatePath("/dashboard/publisher");
  revalidatePath("/dashboard/video-studio");
  revalidatePath("/dashboard/post-studio");
  return { ok: true };
}
