import type { APIRoute } from "astro";
import { sqlOne } from "@/lib/db";
import { jsonError, assertSameOriginMutation, clientIp } from "@/lib/http";
import { hashPassword, newId } from "@/lib/ids";
import { rateLimit } from "@/lib/rate-limit";
import { createSession, serializeSessionCookie } from "@/lib/session";

async function handlePOST(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;
  if (!(await rateLimit(`signup:${clientIp(request)}`, 8, 15 * 60 * 1000))) {
    return jsonError("Too many sign-up attempts. Try again later.", 429);
  }
  const body = (await request.json().catch(() => null)) as
    | { name?: string; email?: string; password?: string }
    | null;
  const name = body?.name?.trim() ?? "";
  const email = body?.email?.trim().toLowerCase() ?? "";
  const password = body?.password ?? "";
  if (!name || name.length > 80) return jsonError("Enter your name.", 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return jsonError("Enter a valid email.", 400);
  if (password.length < 8) return jsonError("Password must be at least 8 characters.", 400);
  const existing = await sqlOne("select id from users where email = $1", [email]);
  if (existing) return jsonError("An account with this email already exists.", 409);
  const id = newId("usr_");
  await sqlOne(
    "insert into users (id, email, name, password_hash, credits, plan) values ($1, $2, $3, $4, 30, 'free') returning id",
    [id, email, name, await hashPassword(password)],
  );
  const token = await createSession(id);
  const response = Response.json({ ok: true, credits: 30 });
  response.headers.append("Set-Cookie", serializeSessionCookie(token, request));
  return response;
}

export const POST: APIRoute = ({ request }) => handlePOST(request);
