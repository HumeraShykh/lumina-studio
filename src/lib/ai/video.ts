import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { env, hasKling, hasReplicate, hasRunway, hasVeo } from "../config";
import { watermarkVideo } from "../media";

export type VideoRequest = {
  prompt: string;
  aspect: "16:9" | "9:16" | "1:1";
  duration: number;
  watermark: boolean;
};

export type VideoResult = {
  bytes: Buffer;
  mode: "live" | "sample";
  provider: string;
};

export async function generateVideo(
  input: VideoRequest,
  onProgress: (progress: number) => Promise<void>,
): Promise<VideoResult> {
  const provider = env("VIDEO_PROVIDER").toLowerCase();
  if (provider === "runway" && hasRunway()) return runway(input, onProgress);
  if (provider === "kling" && hasKling()) return kling(input, onProgress);
  if (provider === "veo" && hasVeo()) return veo(input, onProgress);
  if (hasReplicate()) return replicate(input, onProgress);
  if (hasRunway()) return runway(input, onProgress);
  if (hasVeo()) return veo(input, onProgress);
  return sampleVideo(input, onProgress);
}

async function sampleVideo(
  input: VideoRequest,
  onProgress: (progress: number) => Promise<void>,
): Promise<VideoResult> {
  for (const step of [15, 35, 55, 75, 90]) {
    await onProgress(step);
    await sleep(350);
  }
  let bytes: Buffer = await readFile(join(process.cwd(), "public/demo/preview.mp4"));
  if (input.watermark) bytes = await watermarkVideo(bytes);
  await onProgress(100);
  return { bytes, mode: "sample", provider: "sample" };
}

async function replicate(
  input: VideoRequest,
  onProgress: (progress: number) => Promise<void>,
): Promise<VideoResult> {
  const model = env("REPLICATE_VIDEO_MODEL") || "minimax/video-01";
  await onProgress(10);
  const created = await fetch("https://api.replicate.com/v1/models/" + model + "/predictions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env("REPLICATE_API_TOKEN")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      input: {
        prompt: input.prompt,
        aspect_ratio: input.aspect,
      },
    }),
  });
  if (!created.ok) throw new Error("Video generation failed to start.");
  let prediction = (await created.json()) as {
    id: string;
    status: string;
    output?: string | string[];
    error?: string;
    urls?: { get?: string };
  };
  const pollUrl = prediction.urls?.get || `https://api.replicate.com/v1/predictions/${prediction.id}`;
  for (let i = 0; i < 60; i++) {
    if (prediction.status === "succeeded") break;
    if (prediction.status === "failed" || prediction.status === "canceled") {
      throw new Error(prediction.error || "Video generation failed.");
    }
    await sleep(3000);
    await onProgress(Math.min(90, 15 + i * 2));
    const polled = await fetch(pollUrl, {
      headers: { Authorization: `Bearer ${env("REPLICATE_API_TOKEN")}` },
    });
    prediction = (await polled.json()) as typeof prediction;
  }
  const output = Array.isArray(prediction.output) ? prediction.output[0] : prediction.output;
  if (!output) throw new Error("Video generation timed out.");
      let bytes: Buffer = await downloadAllowed(output);
  if (input.watermark) bytes = await watermarkVideo(bytes);
  await onProgress(100);
  return { bytes, mode: "live", provider: "replicate" };
}

async function runway(
  input: VideoRequest,
  onProgress: (progress: number) => Promise<void>,
): Promise<VideoResult> {
  await onProgress(12);
  const ratio = input.aspect === "9:16" ? "720:1280" : input.aspect === "1:1" ? "960:960" : "1280:720";
  const created = await fetch("https://api.dev.runwayml.com/v1/text_to_video", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env("RUNWAY_API_KEY")}`,
      "Content-Type": "application/json",
      "X-Runway-Version": "2024-11-06",
    },
    body: JSON.stringify({
      model: env("RUNWAY_MODEL") || "gen3a_turbo",
      promptText: input.prompt,
      ratio,
      duration: input.duration <= 5 ? 5 : 10,
    }),
  });
  if (!created.ok) throw new Error("Runway could not start this video.");
  const task = (await created.json()) as { id: string };
  for (let i = 0; i < 60; i++) {
    await sleep(3000);
    await onProgress(Math.min(90, 15 + i * 2));
    const polled = await fetch(`https://api.dev.runwayml.com/v1/tasks/${task.id}`, {
      headers: {
        Authorization: `Bearer ${env("RUNWAY_API_KEY")}`,
        "X-Runway-Version": "2024-11-06",
      },
    });
    const data = (await polled.json()) as { status?: string; output?: string[]; failure?: string };
    if (data.status === "SUCCEEDED" && data.output?.[0]) {
      let bytes: Buffer = await downloadAllowed(data.output[0]);
      if (input.watermark) bytes = await watermarkVideo(bytes);
      await onProgress(100);
      return { bytes, mode: "live", provider: "runway" };
    }
    if (data.status === "FAILED") throw new Error(data.failure || "Runway generation failed.");
  }
  throw new Error("Video generation timed out.");
}

async function kling(
  input: VideoRequest,
  onProgress: (progress: number) => Promise<void>,
): Promise<VideoResult> {
  await onProgress(20);
  const response = await fetch("https://api.klingai.com/v1/videos/text2video", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env("KLING_API_KEY")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      prompt: input.prompt,
      aspect_ratio: input.aspect,
      duration: String(Math.min(10, Math.max(5, input.duration))),
    }),
  });
  if (!response.ok) throw new Error("Kling could not start this video.");
  const started = (await response.json()) as { data?: { task_id?: string } };
  const taskId = started.data?.task_id;
  if (!taskId) throw new Error("Kling did not return a task.");
  for (let i = 0; i < 60; i++) {
    await sleep(3000);
    await onProgress(Math.min(90, 20 + i * 2));
    const polled = await fetch(`https://api.klingai.com/v1/videos/text2video/${taskId}`, {
      headers: { Authorization: `Bearer ${env("KLING_API_KEY")}` },
    });
    const data = (await polled.json()) as {
      data?: { task_status?: string; task_result?: { videos?: { url?: string }[] } };
    };
    const url = data.data?.task_result?.videos?.[0]?.url;
    if (data.data?.task_status === "succeed" && url) {
      let bytes: Buffer = await downloadAllowed(url);
      if (input.watermark) bytes = await watermarkVideo(bytes);
      await onProgress(100);
      return { bytes, mode: "live", provider: "kling" };
    }
    if (data.data?.task_status === "failed") throw new Error("Kling generation failed.");
  }
  throw new Error("Video generation timed out.");
}

async function veo(
  input: VideoRequest,
  onProgress: (progress: number) => Promise<void>,
): Promise<VideoResult> {
  await onProgress(18);
  const key = env("VEO_API_KEY") || env("GEMINI_API_KEY");
  const model = env("VEO_MODEL") || "veo-2.0-generate-001";
  const started = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:predictLongRunning?key=${key}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        instances: [{ prompt: input.prompt }],
        parameters: { aspectRatio: input.aspect, durationSeconds: input.duration },
      }),
    },
  );
  if (!started.ok) throw new Error("Veo could not start this video.");
  const op = (await started.json()) as { name?: string };
  if (!op.name) throw new Error("Veo did not return an operation.");
  for (let i = 0; i < 60; i++) {
    await sleep(4000);
    await onProgress(Math.min(90, 18 + i * 2));
    const polled = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/${op.name}?key=${key}`,
    );
    const data = (await polled.json()) as {
      done?: boolean;
      response?: { generateVideoResponse?: { generatedSamples?: { video?: { uri?: string } }[] } };
      error?: { message?: string };
    };
    if (data.error) throw new Error("Veo generation failed.");
    const uri = data.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri;
    if (data.done && uri) {
      let bytes: Buffer = await downloadAllowed(uri, key);
      if (input.watermark) bytes = await watermarkVideo(bytes);
      await onProgress(100);
      return { bytes, mode: "live", provider: "veo" };
    }
  }
  throw new Error("Video generation timed out.");
}

const DOWNLOAD_HOSTS = [
  "replicate.delivery",
  "pbxt.replicate.delivery",
  "runwayml.com",
  "cloudfront.net",
  "klingai.com",
  "googleusercontent.com",
  "googleapis.com",
];

async function downloadAllowed(raw: string, apiKey?: string): Promise<Buffer> {
  const url = new URL(raw);
  if (url.protocol !== "https:") throw new Error("Video download was blocked.");
  const host = url.hostname.toLowerCase();
  const allowed = DOWNLOAD_HOSTS.some((item) => host === item || host.endsWith(`.${item}`));
  if (!allowed) throw new Error("Video download was blocked.");
  const response = await fetch(url, {
    headers: apiKey ? { "x-goog-api-key": apiKey } : undefined,
    redirect: "follow",
  });
  if (!response.ok) throw new Error("Could not download the generated video.");
  return Buffer.from(await response.arrayBuffer());
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
