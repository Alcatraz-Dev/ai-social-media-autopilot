import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "@/db";
import { jobRuns } from "@/db/schema";
import { isJobsConfigured, serverEnv } from "@/lib/env";
import { IntegrationNotConfiguredError } from "@/lib/ai";
import { eq } from "drizzle-orm";

export interface DispatchResult {
  dispatched: boolean;
  reason?: string;
  runId?: string;
  providerRunId?: string;
}

/**
 * Hands work to CloudHike Jobs. We never rely on the request lifetime or the
 * browser staying open. Without Jobs configured the run is recorded as
 * `not_configured` so the UI can show the truth.
 */
export async function dispatchJob(params: {
  kind: string;
  path: string;
  body?: Record<string, unknown>;
  runAt?: Date;
  workspaceId?: string;
  idempotencyKey?: string;
}): Promise<DispatchResult> {
  const [run] = await db
    .insert(jobRuns)
    .values({
      kind: params.kind,
      workspaceId: params.workspaceId,
      status: "pending",
      payload: { path: params.path, ...(params.body ?? {}) },
    })
    .returning();

  if (!isJobsConfigured) {
    await db
      .update(jobRuns)
      .set({ status: "not_configured", error: "JOBS_API_URL/JOBS_API_KEY missing", updatedAt: new Date() })
      .where(eq(jobRuns.id, run.id));
    return {
      dispatched: false,
      reason:
        "CloudHike Jobs is not configured. Add JOBS_API_URL and JOBS_API_KEY so scheduled work runs without the browser open.",
      runId: run.id,
    };
  }

  try {
    const response = await fetch(`${serverEnv.jobs.url}/runs`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": serverEnv.jobs.key!,
      },
      body: JSON.stringify({
        url: `${serverEnv.appUrl}${params.path}`,
        method: "POST",
        headers: {
          authorization: `Bearer ${serverEnv.jobSecret ?? ""}`,
          ...(params.idempotencyKey ? { "x-idempotency-key": params.idempotencyKey } : {}),
        },
        body: params.body ?? {},
        ...(params.runAt ? { runAt: params.runAt.toISOString() } : {}),
        retries: 0,
        timeoutSeconds: 240,
        callbackUrl: `${serverEnv.appUrl}/api/jobs/callback`,
      }),
      signal: AbortSignal.timeout(20_000),
    });

    const payload = (await response.json().catch(() => null)) as
      | { id?: string; status?: string; error?: string }
      | null;

    if (!response.ok) {
      throw new IntegrationNotConfiguredError(
        "jobs",
        payload?.error ?? `CloudHike Jobs rejected the run (${response.status}).`,
      );
    }

    await db
      .update(jobRuns)
      .set({
        providerRunId: payload?.id ?? null,
        status: payload?.status ?? "queued",
        updatedAt: new Date(),
      })
      .where(eq(jobRuns.id, run.id));

    return { dispatched: true, runId: run.id, providerRunId: payload?.id };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not reach CloudHike Jobs.";
    await db
      .update(jobRuns)
      .set({ status: "failed", error: message, updatedAt: new Date() })
      .where(eq(jobRuns.id, run.id));
    return { dispatched: false, reason: message, runId: run.id };
  }
}

/** Verifies CloudHike's `t=<unix>,v1=<hex>` HMAC header. */
export function verifyJobsSignature(rawBody: string, header: string | null): boolean {
  const secret = serverEnv.jobs.key;
  if (!secret || !header) return false;
  const parts = Object.fromEntries(header.split(",").map((part) => part.split("=")));
  const timestamp = Number(parts.t);
  if (!timestamp || Math.abs(Date.now() / 1000 - timestamp) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  const provided = parts.v1 ?? "";
  if (expected.length !== provided.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(provided));
}

/** Authorization for CloudHike calling our own job endpoints. */
export function verifyInternalJobAuth(request: Request): boolean {
  const secret = serverEnv.jobSecret;
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("Bearer ")) return false;
  const provided = header.slice(7);
  if (provided.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(provided), Buffer.from(secret));
}
