import type { APIRoute } from "astro";
import { appOrigin, env, hasGoogleAuth } from "@/lib/config";
import { jsonError } from "@/lib/http";
import { newId } from "@/lib/ids";

async function handleGET(request: Request) {
  if (!hasGoogleAuth()) return jsonError("Google sign-in is not configured yet.", 503);
  const state = newId("gst_");
  const redirect = `${appOrigin(request)}/api/auth/google/callback`;
  const params = new URLSearchParams({
    client_id: env("GOOGLE_CLIENT_ID"),
    redirect_uri: redirect,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  const response = Response.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
  response.headers.append(
    "Set-Cookie",
    `lumina_oauth=${state}; Path=/; Max-Age=600; HttpOnly; SameSite=Lax${new URL(request.url).protocol === "https:" || request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https" ? "; Secure" : ""}`,
  );
  return response;
}


export const GET: APIRoute = ({ request }) => handleGET(request);
