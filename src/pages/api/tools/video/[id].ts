import type { APIRoute } from "astro";
import { sqlOne } from "@/lib/db";
import { jsonError } from "@/lib/http";
import { getRequestUser } from "@/lib/session";

export const GET: APIRoute = async ({ request, params }) => {
  const user = await getRequestUser(request);
  if (!user) return jsonError("Sign in to view this video.", 401);
  const id = String(params.id ?? "");
  if (!/^job_[a-f0-9]+$/.test(id)) return jsonError("Video job not found.", 404);
  const job = await sqlOne<{
    status: string;
    progress: number;
    result_json: string | null;
    error: string | null;
    user_id: string;
  }>("select status, progress, result_json, error, user_id from jobs where id = $1", [id]);
  if (!job || job.user_id !== user.id) return jsonError("Video job not found.", 404);
  if (job.status !== "done" || !job.result_json) {
    return Response.json({
      status: job.status,
      progress: Number(job.progress),
      error: job.error,
    });
  }
  const result = JSON.parse(job.result_json) as { mode: string; provider: string; video: string };
  return Response.json({
    status: "done",
    progress: 100,
    mode: result.mode,
    provider: result.provider,
    video: result.video,
  });
};
