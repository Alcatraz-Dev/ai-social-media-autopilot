import { eq } from "drizzle-orm";
import { db } from "@/db";
import { jobRuns } from "@/db/schema";
import { verifyJobsSignature } from "@/lib/jobs";

export const runtime = "nodejs";

/** CloudHike Jobs posts finished runs here. Every request is signature-checked. */
export async function POST(request: Request) {
  const raw = await request.text();
  if (!verifyJobsSignature(raw, request.headers.get("x-cloudhike-signature"))) {
    return new Response("bad signature", { status: 401 });
  }

  let payload: {
    id?: string;
    status?: string;
    error?: string | null;
    response?: { status?: number };
  };
  try {
    payload = JSON.parse(raw) as typeof payload;
  } catch {
    return new Response("invalid json", { status: 400 });
  }

  if (payload.id) {
    await db
      .update(jobRuns)
      .set({
        status: payload.status ?? "unknown",
        error: payload.error ?? null,
        updatedAt: new Date(),
      })
      .where(eq(jobRuns.providerRunId, payload.id));
  }

  return new Response("ok");
}
