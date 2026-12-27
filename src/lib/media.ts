import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export async function extractAudioWav(bytes: Buffer, ext: string): Promise<Buffer> {
  const dir = await mkdtemp(join(tmpdir(), "lumina-"));
  const input = join(dir, `input.${safeExt(ext)}`);
  const output = join(dir, "audio.wav");
  try {
    await writeFile(input, bytes);
    await run("ffmpeg", [
      "-y",
      "-i",
      input,
      "-vn",
      "-ac",
      "1",
      "-ar",
      "16000",
      "-f",
      "wav",
      output,
    ]);
    return await readFile(output);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function watermarkVideo(bytes: Buffer): Promise<Buffer> {
  const dir = await mkdtemp(join(tmpdir(), "lumina-"));
  const input = join(dir, "input.mp4");
  const output = join(dir, "marked.mp4");
  try {
    await writeFile(input, bytes);
    await run("ffmpeg", [
      "-y",
      "-i",
      input,
      "-vf",
      "drawtext=fontfile=/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf:text='Lumina Studio':fontcolor=white@0.8:fontsize=28:x=24:y=h-th-24",
      "-c:a",
      "copy",
      output,
    ]);
    return await readFile(output);
  } catch {
    return bytes;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function safeExt(ext: string): string {
  const clean = ext.toLowerCase().replace(/[^a-z0-9]/g, "");
  return clean || "bin";
}

function run(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
      if (stderr.length > 4000) stderr = stderr.slice(-4000);
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error("Could not process this media file."));
    });
  });
}
