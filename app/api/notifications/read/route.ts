import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { getWorkspaceContext } from "@/lib/session";

export async function POST() {
  const { workspace } = await getWorkspaceContext();
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.workspaceId, workspace.id), isNull(notifications.readAt)));
  return Response.json({ ok: true });
}
