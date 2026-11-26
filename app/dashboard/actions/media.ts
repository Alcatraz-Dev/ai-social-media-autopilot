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
