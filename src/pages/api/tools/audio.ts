import type { APIRoute } from "astro";
import { transcribeAudio } from "@/lib/ai/speech";
import { refundCredits, spendCredits, finishUsage } from "@/lib/credits";
import { fileBytes, validateUpload } from "@/lib/files";
import { assertSameOriginMutation, clientIp, jsonError } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { getRequestUser } from "@/lib/session";
import { plainText, segmentsToSrt, withTimestamps } from "@/lib/transcript";

async function handlePOST(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;
  const user = await getRequestUser(request);
  if (!user) return jsonError("Sign in to transcribe audio. New accounts get 30 free credits.", 401);
  if (!(await rateLimit(`audio:${user.id}:${clientIp(request)}`, 20, 60 * 1000))) {
    return jsonError("Too many requests. Wait a moment and try again.", 429);
  }
  const form = await request.formData();
  const file = form.get("file");
  const language = String(form.get("language") || "auto");
  if (!(file instanceof File)) return jsonError("Upload an audio file or record from the microphone.", 400);
  const invalid = validateUpload(file, "audio");
  if (invalid) return jsonError(invalid, 400);

  const spent = await spendCredits(user, "audio", file.name);
  if (!spent.ok) return jsonError(spent.error, 402);
  try {
    const result = await transcribeAudio(await fileBytes(file), file.name, file.type, language);
    await finishUsage(spent.usageId, "ok", result.provider);
    return Response.json({
      text: plainText(result.segments),
      timestamped: withTimestamps(result.segments),
      srt: segmentsToSrt(result.segments),
      segments: result.segments,
      language: result.language,
      mode: result.mode,
      credits: spent.credits,
    });
  } catch (error) {
    await refundCredits(user.id, "audio", spent.usageId);
    return jsonError(error instanceof Error ? error.message : "Transcription failed.", 502);
  }
}

export const POST: APIRoute = ({ request }) => handlePOST(request);
