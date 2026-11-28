import "server-only";

import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { serverEnv } from "@/lib/env";

/**
 * Seals provider tokens that this app obtains itself (currently Threads).
 *
 * Tokens Composio holds never touch this process; a network is only stored here
 * when the app runs the OAuth flow end to end. AES-256-GCM gives us
 * confidentiality plus tamper detection, and the key is derived from a secret
 * already required by the deployment so there is nothing new to lose.
 */

const CONTEXT = "schedulal/connection-token/v1";

function masterSecret(): string | null {
  return serverEnv.jobSecret ?? serverEnv.auth.cookieSecret ?? null;
}

export function isTokenVaultConfigured(): boolean {
  return masterSecret() !== null;
}

let cachedKey: Buffer | null = null;

function key(): Buffer {
  const secret = masterSecret();
  if (!secret) {
    throw new Error(
      "Token storage needs INTERNAL_JOB_SECRET (or NEON_AUTH_COOKIE_SECRET) to derive an encryption key.",
    );
  }
  if (!cachedKey) {
    cachedKey = Buffer.from(hkdfSync("sha256", secret, "", CONTEXT, 32));
  }
  return cachedKey;
}

/** Returns `base64(iv|authTag|ciphertext)`. */
export function sealToken(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64");
}

/**
 * Opens a sealed token. Throws when the value was written with a different
 * secret (for example after rotating INTERNAL_JOB_SECRET), which the caller
 * must treat as "reconnect required", never as a valid empty token.
 */
export function openToken(sealed: string): string {
  const raw = Buffer.from(sealed, "base64");
  if (raw.length < 29) throw new Error("Sealed token is malformed.");
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const ciphertext = raw.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}
