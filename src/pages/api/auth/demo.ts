import type { APIRoute } from "astro";
import { sqlOne } from "@/lib/db";
import { assertSameOriginMutation, clientIp, jsonError } from "@/lib/http";
import { newId } from "@/lib/ids";
import { rateLimit } from "@/lib/rate-limit";
import { createSession, serializeSessionCookie } from "@/lib/session";

async function handlePOST(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;
  if (!(await rateLimit(`demo:${clientIp(request)}`, 10, 15 * 60 * 1000))) {
    return jsonError("Too many demo sessions. Try again later.", 429);
  }
  const id = newId("usr_");
  const email = `demo-${id.slice(4, 12)}@lumina.local`;
  await sqlOne(
    "insert into users (id, email, name, credits, plan) values ($1, $2, $3, 30, 'free') returning id",
    [id, email, "Demo user"],
  );
  const token = await createSession(id);
  const response = Response.json({ ok: true, credits: 30 });
  response.headers.append("Set-Cookie", serializeSessionCookie(token, request));
  return response;
}

export const POST: APIRoute = ({ request }) => handlePOST(request);
