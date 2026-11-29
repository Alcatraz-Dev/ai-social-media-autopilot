import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/lib/env";

/**
 * A review link lets someone without an account look at a finished set. It is
 * an HMAC over the project id plus an issue time, signed with the app's own job
 * secret, so no session is needed and nothing else becomes public. Links expire
 * after 30 days; deleting the project revokes them immediately.
 */

const TTL_MS = 30 * 24 * 60 * 60 * 1000;

function sign(payload: string): string {
  return createHmac("sha256", serverEnv.jobSecret ?? "").update(payload).digest("base64url");
}

/** Returns the token, or null when the deployment has no signing secret. */
export function reviewToken(projectId: string, issuedAt = Date.now()): string | null {
  if (!serverEnv.jobSecret) return null;
  return `${issuedAt}.${sign(`${projectId}.${issuedAt}`)}`;
}

export function verifyReviewToken(projectId: string, token: string | null | undefined): boolean {
  if (!token || !serverEnv.jobSecret) return false;
  const [issued, signature] = token.split(".");
  if (!issued || !signature) return false;

  const issuedAt = Number(issued);
  if (!Number.isFinite(issuedAt)) return false;
  if (Date.now() - issuedAt > TTL_MS) return false;

  const expected = sign(`${projectId}.${issuedAt}`);
  const given = Buffer.from(signature);
  const wanted = Buffer.from(expected);
  return given.length === wanted.length && timingSafeEqual(given, wanted);
}
