import { publishQueuedPost } from "@/lib/publishing";
import { verifyInternalJobAuth, verifyJobsSignature } from "@/lib/jobs";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request) {
  const raw = await request.text();
  const signature = request.headers.get("x-cloudhike-signature");
  const authorized = verifyInternalJobAuth(request) || verifyJobsSignature(raw, signature);

  if (!authorized) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  let body: { postId?: string } = {};
  try {
    body = raw ? (JSON.parse(raw) as { postId?: string }) : {};
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!body.postId) {
    return Response.json({ error: "postId is required." }, { status: 400 });
  }

  const result = await publishQueuedPost(body.postId);
  return Response.json({ ok: true, ...result });
}
