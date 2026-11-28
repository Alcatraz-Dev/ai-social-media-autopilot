import "server-only";

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/lib/env";

/**
 * Signed, self-contained OAuth `state` values.
 *
 * The callback has to prove the state it received was issued by this app for a
 * specific workspace, without a server-side store. The payload is
 * `randomId.workspaceId.issuedAt.hmac`, so an attacker cannot mint one and an
 * old one expires.
 */

const STATE_TTL_MS = 10 * 60 * 1000;

function secret(): string {
  const value = serverEnv.jobSecret ?? serverEnv.auth.cookieSecret;
  if (!value) {
    throw new Error("OAuth callbacks need INTERNAL_JOB_SECRET to sign their state.");
  }
  return value;
}

function signature(network: string, state: string, workspaceId: string, issuedAt: number): string {
  return createHmac("sha256", secret())
    .update(`${network}.${state}.${workspaceId}.${issuedAt}`)
    .digest("hex")
    .slice(0, 32);
}

export function createOAuthState(network: string, workspaceId: string): string {
  const state = randomBytes(16).toString("hex");
  const issuedAt = Date.now();
  return `${state}.${workspaceId}.${issuedAt}.${signature(network, state, workspaceId, issuedAt)}`;
}

/** Returns the workspace id the state was issued for, or null when it is not ours. */
export function verifyOAuthState(network: string, value: string | undefined | null): string | null {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 4) return null;
  const [state, workspaceId, issuedAtRaw, received] = parts;
  const issuedAt = Number(issuedAtRaw);
  if (!state || !workspaceId || !Number.isFinite(issuedAt)) return null;
  if (Date.now() - issuedAt > STATE_TTL_MS) return null;

  const expected = signature(network, state, workspaceId, issuedAt);
  if (expected.length !== received.length) return null;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(received)) ? workspaceId : null;
}

/** Reads one cookie from a raw request header without pulling in a parser. */
export function readCookie(request: Request, name: string): string | undefined {
  const raw = request.headers.get("cookie");
  if (!raw) return undefined;
  const match = raw
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : undefined;
}
