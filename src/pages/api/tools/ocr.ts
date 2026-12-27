import type { APIRoute } from "astro";
import { readImage } from "@/lib/ai/vision";
import { finishUsage, refundCredits, spendCredits } from "@/lib/credits";
import { fileBytes, validateUpload } from "@/lib/files";
import { assertSameOriginMutation, clientIp, jsonError } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { getRequestUser } from "@/lib/session";

async function handlePOST(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;
  const user = await getRequestUser(request);
  if (!user) return jsonError("Sign in to read text from images. New accounts get 30 free credits.", 401);
  if (!(await rateLimit(`ocr:${user.id}:${clientIp(request)}`, 30, 60 * 1000))) {
    return jsonError("Too many requests. Wait a moment and try again.", 429);
  }
  const form = await request.formData();
  const file = form.get("file");
  const language = String(form.get("language") || "auto");
  if (!(file instanceof File)) return jsonError("Upload a PNG, JPG, or WEBP image.", 400);
  const invalid = validateUpload(file, "image");
  if (invalid) return jsonError(invalid, 400);
  const spent = await spendCredits(user, "ocr", file.name);
  if (!spent.ok) return jsonError(spent.error, 402);
  try {
    const result = await readImage(await fileBytes(file), file.type || "image/png", language);
    await finishUsage(spent.usageId, "ok", result.provider);
    return Response.json({
      text: result.text,
      mode: result.mode,
      credits: spent.credits,
    });
  } catch (error) {
    await refundCredits(user.id, "ocr", spent.usageId);
    return jsonError(error instanceof Error ? error.message : "OCR failed.", 502);
  }
}

export const POST: APIRoute = ({ request }) => handlePOST(request);
