import { sql, sqlOne } from "./db";
import { newId, sha256 } from "./ids";

export const SESSION_COOKIE = "lumina_session";
const SESSION_DAYS = 30;

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  credits: number;
  plan: string;
};

export async function createSession(userId: string): Promise<string> {
  const token = newId("tok_");
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await sql(
    "insert into sessions (id, user_id, token_hash, expires_at) values ($1, $2, $3, $4)",
    [newId("ses_"), userId, sha256(token), expires.toISOString()],
  );
  return token;
}

export function sessionCookie(token: string, request?: Request) {
  const forwarded = request?.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const https = forwarded === "https" || (request ? new URL(request.url).protocol === "https:" : false);
  return {
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: https,
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  };
}

export function serializeSessionCookie(token: string, request: Request) {
  const cookie = sessionCookie(token, request);
  return `${cookie.name}=${cookie.value}; Path=${cookie.path}; Max-Age=${cookie.maxAge}; HttpOnly; SameSite=Lax${cookie.secure ? "; Secure" : ""}`;
}

export async function clearSessionCookie(request: Request) {
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie.match(/(?:^|;\s*)lumina_session=([^;]+)/);
  const token = match?.[1] ? decodeURIComponent(match[1]) : undefined;
  if (token) {
    await sql("delete from sessions where token_hash = $1", [sha256(token)]);
  }
}

export async function userFromToken(token: string | undefined): Promise<SessionUser | null> {
  if (!token) return null;
  const row = await sqlOne<SessionUser & { expires_at: string }>(
    `select u.id, u.email, u.name, u.credits, u.plan, s.expires_at
     from sessions s
     join users u on u.id = s.user_id
     where s.token_hash = $1`,
    [sha256(token)],
  );
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await sql("delete from sessions where token_hash = $1", [sha256(token)]);
    return null;
  }
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    credits: Number(row.credits),
    plan: row.plan,
  };
}

export async function getRequestUser(request: Request): Promise<SessionUser | null> {
  const cookie = request.headers.get("cookie") ?? "";
  const match = cookie.match(/(?:^|;\s*)lumina_session=([^;]+)/);
  const token = match?.[1] ? decodeURIComponent(match[1]) : undefined;
  return userFromToken(token);
}

