"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { aiSettings, brandProfiles, user, workspaces } from "@/db/schema";
import { requireWorkspace } from "@/lib/session";

export interface SettingsState {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
}

const profileSchema = z.object({
  name: z.string().trim().min(2, "Your name needs at least 2 characters.").max(80),
  workspaceName: z.string().trim().min(2, "Workspace name is too short.").max(80),
  timezone: z.string().trim().min(2).max(64),
});

export async function saveProfileAction(
  _previous: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const parsed = profileSchema.safeParse({
    name: formData.get("name"),
    workspaceName: formData.get("workspaceName"),
    timezone: formData.get("timezone"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: "Check the highlighted fields.",
      fieldErrors: Object.fromEntries(
        parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
      ),
    };
  }

  const { user: current, workspace } = await requireWorkspace();

  await db
    .update(user)
    .set({ name: parsed.data.name, updatedAt: new Date() })
    .where(eq(user.id, current.id));
  await db
    .update(workspaces)
    .set({ name: parsed.data.workspaceName, timezone: parsed.data.timezone, updatedAt: new Date() })
    .where(eq(workspaces.id, workspace.id));

  revalidatePath("/dashboard");
  revalidatePath("/dashboard/settings/profile");
  return { status: "success", message: "Profile updated." };
}

const brandSchema = z.object({
  businessName: z.string().trim().max(120).default(""),
  description: z.string().trim().max(1200).default(""),
  audience: z.string().trim().max(600).default(""),
  voice: z.string().trim().max(600).default(""),
  languages: z.string().trim().max(200).default(""),
  preferences: z.string().trim().max(1000).default(""),
  knowledge: z.string().trim().max(4000).default(""),
});

export async function saveBrandAction(
  _previous: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const parsed = brandSchema.safeParse({
    businessName: formData.get("businessName") ?? "",
    description: formData.get("description") ?? "",
    audience: formData.get("audience") ?? "",
    voice: formData.get("voice") ?? "",
    languages: formData.get("languages") ?? "",
    preferences: formData.get("preferences") ?? "",
    knowledge: formData.get("knowledge") ?? "",
  });
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Check the form." };
  }

  const { workspace } = await requireWorkspace();
  const data = parsed.data;

  await db
    .update(brandProfiles)
    .set({
      businessName: data.businessName,
      description: data.description,
      audience: data.audience,
      voice: data.voice,
      languages: data.languages
        .split(",")
        .map((language) => language.trim())
        .filter(Boolean),
      preferences: data.preferences,
      knowledge: data.knowledge,
      updatedAt: new Date(),
    })
    .where(eq(brandProfiles.workspaceId, workspace.id));

  revalidatePath("/dashboard/settings/ai");
  revalidatePath("/dashboard/studio");
  return { status: "success", message: "Brand context saved." };
}

const aiSchema = z.object({
  model: z.string().trim().max(160).default(""),
  temperature: z.coerce.number().int().min(0).max(100),
  maxTokens: z.coerce.number().int().min(64).max(2000),
  monthlyTokenBudget: z.coerce.number().int().min(1000).max(50_000_000),
  defaultTone: z.string().trim().max(60).default("Confident"),
  defaultLanguage: z.string().trim().max(60).default("English"),
});

export async function saveAiAction(
  _previous: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const parsed = aiSchema.safeParse({
    model: formData.get("model") ?? "",
    temperature: formData.get("temperature"),
    maxTokens: formData.get("maxTokens"),
    monthlyTokenBudget: formData.get("monthlyTokenBudget"),
    defaultTone: formData.get("defaultTone") ?? "Confident",
    defaultLanguage: formData.get("defaultLanguage") ?? "English",
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Check the AI settings.",
    };
  }

  const { workspace } = await requireWorkspace();
  await db
    .update(aiSettings)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(aiSettings.workspaceId, workspace.id));

  revalidatePath("/dashboard/settings/ai");
  revalidatePath("/dashboard/studio");
  return { status: "success", message: "AI settings saved." };
}

export async function saveNotificationsAction(
  _previous: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  const { workspace } = await requireWorkspace();

  await db
    .update(workspaces)
    .set({
      notifyOnPublish: formData.get("notifyOnPublish") === "on",
      notifyOnFailure: formData.get("notifyOnFailure") === "on",
      notifyOnAutomation: formData.get("notifyOnAutomation") === "on",
      updatedAt: new Date(),
    })
    .where(eq(workspaces.id, workspace.id));

  revalidatePath("/dashboard/settings/notifications");
  return { status: "success", message: "Notification preferences saved." };
}
