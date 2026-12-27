import type { APIRoute } from "astro";
import { summarizeText } from "@/lib/ai/llm";
import { transcribeAudio } from "@/lib/ai/speech";
import { fetchYoutubeCaptions, youtubeId } from "@/lib/ai/youtube";
import { mockAudioSegments } from "@/lib/ai/mock";
import { finishUsage, refundCredits, spendCredits } from "@/lib/credits";
import { extOf, fileBytes, validateUpload } from "@/lib/files";
import { assertSameOriginMutation, clientIp, jsonError } from "@/lib/http";
import { extractAudioWav } from "@/lib/media";
import { rateLimit } from "@/lib/rate-limit";
import { getRequestUser } from "@/lib/session";
import {
  plainText,
  segmentsToSrt,
  summarizeBullets,
  withTimestamps,
  type Segment,
} from "@/lib/transcript";

async function handlePOST(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;
  const user = await getRequestUser(request);
  if (!user) return jsonError("Sign in to transcribe video. New accounts get 30 free credits.", 401);
  if (!(await rateLimit(`vtext:${user.id}:${clientIp(request)}`, 10, 60 * 1000))) {
    return jsonError("Too many requests. Wait a moment and try again.", 429);
  }

  const form = await request.formData();
  const file = form.get("file");
  const youtube = String(form.get("youtube") || "").trim();
  const language = String(form.get("language") || "auto");

  let label = "video";
  if (file instanceof File) {
    const invalid = validateUpload(file, "video");
    if (invalid) return jsonError(invalid, 400);
    label = file.name;
  } else if (youtube) {
    if (!youtubeId(youtube)) return jsonError("Enter a valid YouTube link.", 400);
    label = youtube;
  } else {
    return jsonError("Upload an MP4 or MOV, or paste a YouTube link.", 400);
  }

  const spent = await spendCredits(user, "videoText", label);
  if (!spent.ok) return jsonError(spent.error, 402);

  try {
    let segments: Segment[] = [];
    let mode: "live" | "sample" = "sample";
    if (file instanceof File) {
      const wav = await extractAudioWav(await fileBytes(file), extOf(file.name) || "mp4");
      const speech = await transcribeAudio(wav, "audio.wav", "audio/wav", language);
      segments = speech.segments;
      mode = speech.mode;
    } else {
      const id = youtubeId(youtube)!;
      const captions = await fetchYoutubeCaptions(id);
      if (captions.length) {
        segments = captions;
        mode = "live";
      } else {
        segments = mockAudioSegments(language);
        mode = "sample";
      }
    }
    const text = plainText(segments);
    const llmSummary = await summarizeText(text);
    const summary = llmSummary.length ? llmSummary : summarizeBullets(text);
    await finishUsage(spent.usageId, "ok", mode);
    return Response.json({
      text,
      timestamped: withTimestamps(segments),
      srt: segmentsToSrt(segments),
      summary,
      mode,
      credits: spent.credits,
    });
  } catch (error) {
    await refundCredits(user.id, "videoText", spent.usageId);
    return jsonError(error instanceof Error ? error.message : "Could not transcribe this video.", 502);
  }
}

export const POST: APIRoute = ({ request }) => handlePOST(request);
