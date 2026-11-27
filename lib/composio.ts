import "server-only";

import { isComposioConfigured, serverEnv } from "@/lib/env";
import { IntegrationNotConfiguredError } from "@/lib/ai";

export class ComposioError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "ComposioError";
    this.status = status;
  }
}

export interface ComposioAccount {
  id: string;
  toolkitSlug: string;
  userId: string;
  status: string;
  alias?: string | null;
  createdAt?: string;
}

interface RawAccount {
  id?: string;
  nanoid?: string;
  status?: string;
  user_id?: string;
  toolkit?: { slug?: string } | string;
  toolkit_slug?: string;
  alias?: string | null;
  created_at?: string;
}

function normalizeAccount(raw: RawAccount): ComposioAccount | null {
  const id = raw.id ?? raw.nanoid;
  const toolkit =
    typeof raw.toolkit === "string" ? raw.toolkit : raw.toolkit?.slug ?? raw.toolkit_slug ?? "";
  if (!id) return null;
  return {
    id,
    toolkitSlug: toolkit.toLowerCase(),
    userId: raw.user_id ?? "",
    status: (raw.status ?? "UNKNOWN").toUpperCase(),
    alias: raw.alias ?? null,
    createdAt: raw.created_at,
  };
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!isComposioConfigured) {
    throw new IntegrationNotConfiguredError(
      "composio",
      "Composio is not configured. Add COMPOSIO_API_KEY to enable social connections.",
    );
  }

  const response = await fetch(`${serverEnv.composio.baseUrl}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      "x-api-key": serverEnv.composio.apiKey!,
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(30_000),
    cache: "no-store",
  });

  const text = await response.text();
  const payload = text ? (JSON.parse(text) as unknown) : null;

  if (!response.ok) {
    const message =
      (payload as { error?: { message?: string }; message?: string } | null)?.error?.message ??
      (payload as { message?: string } | null)?.message ??
      `Composio responded ${response.status}.`;
    throw new ComposioError(message, response.status);
  }

  return payload as T;
}

export async function listConnectedAccounts(params?: {
  userId?: string;
  toolkitSlug?: string;
}): Promise<ComposioAccount[]> {
  const query = new URLSearchParams();
  if (params?.userId) query.set("user_ids", params.userId);
  if (params?.toolkitSlug) query.set("toolkit_slugs", params.toolkitSlug);
  query.set("limit", "100");

  const payload = await request<{ items?: RawAccount[]; data?: RawAccount[] }>(
    `/connected_accounts?${query.toString()}`,
  );
  const items = payload.items ?? payload.data ?? [];
  return items.map(normalizeAccount).filter((account): account is ComposioAccount => !!account);
}

/** Creates a hosted auth link the user is redirected to. */
export async function createConnectionLink(params: {
  authConfigId: string;
  userId: string;
  callbackUrl?: string;
}): Promise<{ id?: string; redirectUrl: string; status?: string }> {
  const payload = await request<{
    id?: string;
    redirect_url?: string;
    redirectUrl?: string;
    status?: string;
  }>("/connected_accounts/link", {
    method: "POST",
    body: JSON.stringify({
      auth_config_id: params.authConfigId,
      user_id: params.userId,
      ...(params.callbackUrl ? { callback_url: params.callbackUrl } : {}),
    }),
  });

  const redirectUrl = payload.redirect_url ?? payload.redirectUrl;
  if (!redirectUrl) {
    throw new ComposioError("Composio did not return an authorization URL for this toolkit.");
  }
  return { id: payload.id, redirectUrl, status: payload.status };
}

export async function deleteConnectedAccount(accountId: string): Promise<void> {
  await request(`/connected_accounts/${encodeURIComponent(accountId)}`, { method: "DELETE" });
}

/**
 * Returns an auth config for a toolkit, creating a Composio-managed one when
 * the project has none. A fresh Composio project has zero auth configs, which
 * previously dead-ended the connect flow with `no_auth_config` even though the
 * API key was valid.
 */
export async function ensureAuthConfig(toolkitSlug: string): Promise<string> {
  const existing = await listAuthConfigs(toolkitSlug);
  const managed = existing.find((config) => config.managed) ?? existing[0];
  if (managed) return managed.id;

  const created = await request<{
    auth_config?: { id?: string };
    id?: string;
  }>("/auth_configs", {
    method: "POST",
    body: JSON.stringify({
      toolkit: { slug: toolkitSlug },
      auth_config: { type: "use_composio_managed_auth" },
    }),
  });

  const authConfigId = created.auth_config?.id ?? created.id;
  if (!authConfigId) {
    throw new ComposioError(
      `Composio did not return an auth config for ${toolkitSlug}. Enable managed auth for this toolkit in the Composio dashboard.`,
    );
  }
  return authConfigId;
}

export async function listAuthConfigs(toolkitSlug: string): Promise<
  Array<{ id: string; toolkitSlug: string; authScheme?: string; managed?: boolean }>
> {
  const payload = await request<{
    items?: Array<{
      id?: string;
      auth_scheme?: string;
      is_composio_managed?: boolean;
      toolkit?: { slug?: string };
    }>;
    data?: Array<{
      id?: string;
      auth_scheme?: string;
      is_composio_managed?: boolean;
      toolkit?: { slug?: string };
    }>;
  }>(`/auth_configs?toolkit_slug=${encodeURIComponent(toolkitSlug)}&limit=100`);

  const items = payload.items ?? payload.data ?? [];
  return items
    .filter((item): item is { id: string } & typeof item => typeof item.id === "string")
    .map((item) => ({
      id: item.id,
      toolkitSlug: item.toolkit?.slug?.toLowerCase() ?? toolkitSlug,
      authScheme: item.auth_scheme,
      managed: item.is_composio_managed,
    }));
}

export interface ToolExecution {
  successful: boolean;
  data: unknown;
  error: string | null;
  raw: unknown;
}

/**
 * Executes a toolkit action for one user. Success is only reported when the
 * provider says so; callers must never assume an action happened.
 */
export async function executeTool(
  toolSlug: string,
  params: {
    userId: string;
    connectedAccountId?: string | null;
    args: Record<string, unknown>;
  },
): Promise<ToolExecution> {
  const payload = await request<{
    successful?: boolean;
    error?: string | null;
    data?: unknown;
    response_data?: unknown;
  }>(`/tools/execute/${encodeURIComponent(toolSlug)}`, {
    method: "POST",
    body: JSON.stringify({
      user_id: params.userId,
      ...(params.connectedAccountId ? { connected_account_id: params.connectedAccountId } : {}),
      arguments: params.args,
      version: "latest",
    }),
  });

  const successful = payload.successful === true;
  return {
    successful,
    data: payload.data ?? payload.response_data ?? null,
    error: payload.error ?? (successful ? null : "The provider did not confirm this action."),
    raw: payload,
  };
}

const ID_PATTERNS = [
  /"id"\s*:\s*"([^"]+)"/,
  /"post_id"\s*:\s*"([^"]+)"/,
  /"comment_id"\s*:\s*"([^"]+)"/,
  /"uri"\s*:\s*"([^"]+)"/,
];

/** Best-effort extraction of a provider object id from a tool result. */
export function extractProviderId(data: unknown): string | null {
  const direct = data as { id?: unknown; post_id?: unknown; comment_id?: unknown } | null;
  if (direct && typeof direct.id === "string") return direct.id;
  if (direct && typeof direct.post_id === "string") return direct.post_id;
  if (direct && typeof direct.comment_id === "string") return direct.comment_id;
  const text = JSON.stringify(data ?? {});
  for (const pattern of ID_PATTERNS) {
    const match = text.match(pattern);
    if (match?.[1]) return match[1];
  }
  return null;
}
