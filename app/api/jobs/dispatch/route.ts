import { dispatchAllDue } from "@/lib/publishing";
import { verifyInternalJobAuth, verifyJobsSignature } from "@/lib/jobs";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Recurring sweep for scheduled work. Call it from a CloudHike Jobs schedule
 * (every 5 minutes) or from any external cron with the internal bearer token.
 * Safe to call repeatedly: targets are claimed atomically.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  const signature = request.headers.get("x-cloudhike-signature");
  const authorized = verifyInternalJobAuth(request) || verifyJobsSignature(raw, signature);

  if (!authorized) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  const result = await dispatchAllDue();
  return Response.json({ ok: true, ...result });
}

export function GET() {
  return Response.json({ error: "Use POST with the internal bearer token." }, { status: 405 });
}
