import type { APIRoute } from "astro";
import { sqlOne } from "@/lib/db";
import { jsonError, assertSameOriginMutation, clientIp } from "@/lib/http";
import { verifyPassword } from "@/lib/ids";
import { rateLimit } from "@/lib/rate-limit";
import { createSession, serializeSessionCookie } from "@/lib/session";

async function handlePOST(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;
  if (!(await rateLimit(`login:${clientIp(request)}`, 12, 15 * 60 * 1000))) {
    return jsonError("Too many login attempts. Try again later.", 429);
  }
  const body = (await request.json().catch(() => null)) as
    | { email?: string; password?: string }
    | null;
  const email = body?.email?.trim().toLowerCase() ?? "";
  const password = body?.password ?? "";
  const user = await sqlOne<{ id: string; password_hash: string | null; credits: number }>(
    "select id, password_hash, credits from users where email = $1",
    [email],
  );
  if (!user?.password_hash || !(await verifyPassword(password, user.password_hash))) {
    return jsonError("Email or password is incorrect.", 401);
  }
  const token = await createSession(user.id);
  const response = Response.json({ ok: true, credits: Number(user.credits) });
  response.headers.append("Set-Cookie", serializeSessionCookie(token, request));
  return response;
}

export const POST: APIRoute = ({ request }) => handlePOST(request);
