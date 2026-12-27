import type { APIRoute } from "astro";
import { enhancePrompt } from "@/lib/ai/llm";
import { assertSameOriginMutation, clientIp, jsonError } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { getRequestUser } from "@/lib/session";

async function handlePOST(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;
  const user = await getRequestUser(request);
  if (!user) return jsonError("Sign in to enhance a prompt.", 401);
  if (!(await rateLimit(`enhance:${user.id}:${clientIp(request)}`, 20, 60 * 1000))) {
    return jsonError("Too many requests. Wait a moment and try again.", 429);
  }
  const body = (await request.json().catch(() => null)) as { idea?: string } | null;
  const idea = body?.idea?.trim() ?? "";
  if (idea.length < 3 || idea.length > 500) return jsonError("Enter a short video idea first.", 400);
  try {
    const result = await enhancePrompt(idea);
    return Response.json(result);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Could not enhance the prompt.", 502);
  }
}

export const POST: APIRoute = ({ request }) => handlePOST(request);
