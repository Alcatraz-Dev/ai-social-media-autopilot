import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  aiSettings,
  brandProfiles,
  user,
  workspaceMembers,
  workspaces,
  type AiSettings,
  type BrandProfile,
  type Workspace,
} from "@/db/schema";
import { getCloudHikeSession, type CloudHikeUser } from "@/lib/cloudhike-auth";
import { isAuthConfigured } from "@/lib/env";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  image?: string | null;
  plan?: string | null;
};

export const SESSION_COOKIE = "socialiq_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

/**
 * CloudHike returns a bearer token and uses no cookies. We own the cookie: it
 * is HTTP-only so page scripts never see the token, and every server render
 * validates it against the provider instead of trusting its contents.
 */
export async function setSessionCookie(token: string): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function clearSessionCookie(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function readSessionToken(): Promise<string | null> {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

/** Validated identity for this request, shared across server components. */
const readAuthUser = cache(async (): Promise<CloudHikeUser | null> => {
  if (!isAuthConfigured) return null;
  const token = await readSessionToken();
  if (!token) return null;
  try {
    return await getCloudHikeSession(token);
  } catch (error) {
    console.warn(
      "[socialiq] Could not validate the session with CloudHike Auth:",
      error instanceof Error ? error.message : error,
    );
    return null;
  }
});

/**
 * Maps a CloudHike identity onto the local profile row that owns workspaces.
 * An account created before the provider switch is adopted by email, so its
 * workspace, posts and settings stay attached.
 */
async function syncLocalUser(authUser: CloudHikeUser) {
  const [byAuthId] = await db
    .select()
    .from(user)
    .where(eq(user.authUserId, authUser.id))
    .limit(1);

  if (byAuthId) {
    const changes: Partial<typeof user.$inferInsert> = {};
    if (authUser.name && byAuthId.name !== authUser.name) changes.name = authUser.name;
    if (authUser.image && byAuthId.image !== authUser.image) changes.image = authUser.image;
    if (authUser.emailVerified && !byAuthId.emailVerified) changes.emailVerified = true;
    if (Object.keys(changes).length === 0) return byAuthId;

    const [updated] = await db
      .update(user)
      .set({ ...changes, updatedAt: new Date() })
      .where(eq(user.id, byAuthId.id))
      .returning();
    return updated ?? byAuthId;
  }

  const [byEmail] = await db
    .select()
    .from(user)
    .where(sql`lower(${user.email}) = ${authUser.email.toLowerCase()}`)
    .limit(1);

  if (byEmail) {
    const [adopted] = await db
      .update(user)
      .set({
        authUserId: authUser.id,
        emailVerified: authUser.emailVerified || byEmail.emailVerified,
        ...(authUser.image ? { image: authUser.image } : {}),
        updatedAt: new Date(),
      })
      .where(eq(user.id, byEmail.id))
      .returning();
    return adopted ?? byEmail;
  }

  try {
    const [created] = await db
      .insert(user)
      .values({
        id: crypto.randomUUID(),
        authUserId: authUser.id,
        name: authUser.name || authUser.email.split("@")[0],
        email: authUser.email,
        emailVerified: authUser.emailVerified ?? false,
        image: authUser.image ?? null,
      })
      .returning();
    return created;
  } catch (error) {
    // Two first requests can race the insert; the unique authUserId wins.
    const [raced] = await db
      .select()
      .from(user)
      .where(eq(user.authUserId, authUser.id))
      .limit(1);
    if (raced) return raced;
    throw error;
  }
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const authUser = await readAuthUser();
  if (!authUser) return null;

  const profile = await syncLocalUser(authUser);
  if (!profile) return null;

  return {
    id: profile.id,
    name: profile.name,
    email: profile.email,
    image: profile.image ?? null,
    plan: profile.plan ?? "free",
  };
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/**
 * Every user gets exactly one personal workspace on first use. Workspace ids are
 * never accepted from the client: they are always resolved from the session.
 */
export async function ensureWorkspace(user: SessionUser): Promise<Workspace> {
  const existing = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.ownerId, user.id))
    .limit(1);

  if (existing[0]) return existing[0];

  const name = user.name?.trim() ? `${user.name.trim().split(" ")[0]}'s workspace` : "My workspace";
  await db.insert(workspaces).values({ name, ownerId: user.id }).onConflictDoNothing();

  const created = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.ownerId, user.id))
    .limit(1);

  const workspace = created[0];
  if (!workspace) throw new Error("Could not create a workspace for this account.");

  await db
    .insert(workspaceMembers)
    .values({ workspaceId: workspace.id, userId: user.id, role: "owner" })
    .onConflictDoNothing();
  await db
    .insert(brandProfiles)
    .values({ workspaceId: workspace.id, businessName: user.name ?? "" })
    .onConflictDoNothing();
  await db.insert(aiSettings).values({ workspaceId: workspace.id }).onConflictDoNothing();

  return workspace;
}

export interface WorkspaceContext {
  user: SessionUser;
  workspace: Workspace;
  brand: BrandProfile | null;
  ai: AiSettings | null;
}

export const getWorkspaceContext = cache(async (): Promise<WorkspaceContext> => {
  const user = await requireUser();
  const workspace = await ensureWorkspace(user);

  const [brand] = await db
    .select()
    .from(brandProfiles)
    .where(eq(brandProfiles.workspaceId, workspace.id))
    .limit(1);
  const [ai] = await db
    .select()
    .from(aiSettings)
    .where(eq(aiSettings.workspaceId, workspace.id))
    .limit(1);

  return { user, workspace, brand: brand ?? null, ai: ai ?? null };
});

export async function requireWorkspace(): Promise<WorkspaceContext> {
  return getWorkspaceContext();
}

/**
 * Confirms a record belongs to the caller's workspace. Returns false instead of
 * leaking existence when it does not.
 */
export async function assertWorkspaceOwnership(
  workspaceId: string,
  table: "posts" | "connections" | "media" | "rules" | "comments",
  id: string,
): Promise<boolean> {
  if (!workspaceId || !id) return false;
  const { posts, socialConnections, mediaAssets, automationRules, comments } = await import(
    "@/db/schema"
  );
  const map = {
    posts,
    connections: socialConnections,
    media: mediaAssets,
    rules: automationRules,
    comments,
  } as const;
  const selected = map[table];
  const rows = await db
    .select({ id: selected.id })
    .from(selected)
    .where(and(eq(selected.workspaceId, workspaceId), eq(selected.id, id)))
    .limit(1);
  return rows.length > 0;
}
