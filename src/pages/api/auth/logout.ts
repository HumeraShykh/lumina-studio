import type { APIRoute } from "astro";
import { assertSameOriginMutation } from "@/lib/http";
import { SESSION_COOKIE, clearSessionCookie } from "@/lib/session";

async function handlePOST(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;
  await clearSessionCookie(request);
  const response = Response.json({ ok: true });
  response.headers.append(
    "Set-Cookie",
    `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`,
  );
  return response;
}

export const POST: APIRoute = ({ request }) => handlePOST(request);
