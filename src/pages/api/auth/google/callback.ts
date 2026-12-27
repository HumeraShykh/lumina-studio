import type { APIRoute } from "astro";
import { appOrigin, env, hasGoogleAuth } from "@/lib/config";
import { sql, sqlOne } from "@/lib/db";
import { newId } from "@/lib/ids";
import { createSession, serializeSessionCookie } from "@/lib/session";

async function handleGET(request: Request) {
  const origin = appOrigin(request);
  if (!hasGoogleAuth()) return Response.redirect(`${origin}/login?error=google`);
  const url = new URL(request.url);
  const code = url.searchParams.get("code") ?? "";
  const state = url.searchParams.get("state") ?? "";
  const cookie = request.headers.get("cookie") ?? "";
  const expected = cookie.match(/(?:^|;\s*)lumina_oauth=([^;]+)/)?.[1];
  if (!code || !state || !expected || state !== expected) {
    return Response.redirect(`${origin}/login?error=google`);
  }
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env("GOOGLE_CLIENT_ID"),
      client_secret: env("GOOGLE_CLIENT_SECRET"),
      redirect_uri: `${origin}/api/auth/google/callback`,
      grant_type: "authorization_code",
    }),
  });
  if (!tokenResponse.ok) return Response.redirect(`${origin}/login?error=google`);
  const tokens = (await tokenResponse.json()) as { access_token?: string };
  if (!tokens.access_token) return Response.redirect(`${origin}/login?error=google`);
  const profileResponse = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  if (!profileResponse.ok) return Response.redirect(`${origin}/login?error=google`);
  const profile = (await profileResponse.json()) as {
    id?: string;
    email?: string;
    verified_email?: boolean;
    name?: string;
  };
  const email = profile.email?.trim().toLowerCase() ?? "";
  const googleId = profile.id ?? "";
  if (!email || !googleId || profile.verified_email !== true) {
    return Response.redirect(`${origin}/login?error=google`);
  }

  let user = await sqlOne<{ id: string }>("select id from users where google_id = $1", [googleId]);
  if (!user) {
    const existing = await sqlOne<{ id: string; google_id: string | null }>(
      "select id, google_id from users where email = $1",
      [email],
    );
    if (existing?.google_id && existing.google_id !== googleId) {
      return Response.redirect(`${origin}/login?error=email`);
    }
    if (existing) {
      await sql("update users set google_id = $2, password_hash = null where id = $1", [existing.id, googleId]);
      await sql("delete from sessions where user_id = $1", [existing.id]);
      user = { id: existing.id };
    } else {
      const id = newId("usr_");
      await sqlOne(
        "insert into users (id, email, name, google_id, credits, plan) values ($1, $2, $3, $4, 30, 'free') returning id",
        [id, email, profile.name?.trim() || "Google user", googleId],
      );
      user = { id };
    }
  }
  const session = await createSession(user.id);
  const response = Response.redirect(`${origin}/`);
  response.headers.append("Set-Cookie", serializeSessionCookie(session, request));
  response.headers.append("Set-Cookie", "lumina_oauth=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax");
  return response;
}


export const GET: APIRoute = ({ request }) => handleGET(request);
