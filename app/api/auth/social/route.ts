import { getCloudHikeSession } from "@/lib/cloudhike-auth";
import { setSessionCookie } from "@/lib/session";

export const runtime = "nodejs";

/**
 * Receives the bearer token CloudHike put in the social sign-in fragment. The
 * token is validated with the provider before it is trusted, and only this
 * same-origin page is allowed to submit it.
 */
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin) {
    let originHost: string | null = null;
    try {
      originHost = new URL(origin).host;
    } catch {
      originHost = null;
    }
    if (!originHost || originHost !== new URL(request.url).host) {
      return Response.json({ error: "Unexpected origin." }, { status: 403 });
    }
  }

  let body: { token?: unknown };
  try {
    body = (await request.json()) as { token?: unknown };
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  const token = typeof body.token === "string" ? body.token.trim() : "";
  if (!token) {
    return Response.json({ error: "A session token is required." }, { status: 400 });
  }

  let user;
  try {
    user = await getCloudHikeSession(token);
  } catch {
    return Response.json(
      { error: "Could not reach CloudHike Auth. Try again in a moment." },
      { status: 503 },
    );
  }

  if (!user) {
    return Response.json({ error: "This sign-in link is invalid or has expired." }, { status: 401 });
  }

  await setSessionCookie(token);
  return Response.json({ ok: true });
}
