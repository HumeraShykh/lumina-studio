import type { APIRoute } from "astro";
import { waitUntil } from "@vercel/functions";
import { generateVideo } from "@/lib/ai/video";
import { finishUsage, refundCredits, spendCredits } from "@/lib/credits";
import { sql } from "@/lib/db";
import { assertSameOriginMutation, clientIp, jsonError } from "@/lib/http";
import { newId } from "@/lib/ids";
import { rateLimit } from "@/lib/rate-limit";
import { getRequestUser } from "@/lib/session";

async function handlePOST(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;
  const user = await getRequestUser(request);
  if (!user) return jsonError("Sign in to generate video. New accounts get 30 free credits.", 401);
  if (!(await rateLimit(`video:${user.id}:${clientIp(request)}`, 6, 60 * 1000))) {
    return jsonError("Too many video requests. Wait a moment and try again.", 429);
  }
  const body = (await request.json().catch(() => null)) as {
    prompt?: string;
    aspect?: string;
    duration?: number;
  } | null;
  const prompt = body?.prompt?.trim() ?? "";
  const aspect = body?.aspect === "9:16" || body?.aspect === "1:1" ? body.aspect : "16:9";
  let duration = Number(body?.duration || 4);
  if (prompt.length < 3 || prompt.length > 1200) return jsonError("Enter a video prompt.", 400);
  const freeTier = user.plan === "free";
  if (freeTier) duration = Math.min(duration, 4);
  else duration = Math.min(Math.max(duration, 4), 8);

  const spent = await spendCredits(user, "videoGen", prompt);
  if (!spent.ok) return jsonError(spent.error, 402);

  const jobId = newId("job_");
  await sql(
    "insert into jobs (id, user_id, kind, status, progress) values ($1, $2, 'video', 'running', 5)",
    [jobId, user.id],
  );

  waitUntil(
    runJob(jobId, user.id, spent.usageId, {
      prompt,
      aspect,
      duration,
      watermark: freeTier,
    }),
  );

  return Response.json({ jobId, credits: spent.credits, watermark: freeTier, duration });
}

async function runJob(
  jobId: string,
  userId: string,
  usageId: string,
  input: { prompt: string; aspect: "16:9" | "9:16" | "1:1"; duration: number; watermark: boolean },
) {
  try {
    const result = await generateVideo(input, async (progress) => {
      await sql("update jobs set progress = $2, updated_at = now() where id = $1", [jobId, progress]);
    });
    await sql(
      "update jobs set status = 'done', progress = 100, result_json = $2, updated_at = now() where id = $1",
      [
        jobId,
        JSON.stringify({
          mode: result.mode,
          provider: result.provider,
          video: result.bytes.toString("base64"),
        }),
      ],
    );
    await finishUsage(usageId, "ok", result.provider);
  } catch (error) {
    await refundCredits(userId, "videoGen", usageId);
    await sql(
      "update jobs set status = 'error', error = $2, updated_at = now() where id = $1",
      [jobId, error instanceof Error ? error.message : "Video generation failed."],
    );
  }
}

export const POST: APIRoute = ({ request }) => handlePOST(request);
