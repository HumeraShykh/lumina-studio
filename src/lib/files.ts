import { FILE_LIMITS } from "./config";

const AUDIO_TYPES = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/wave",
  "audio/x-wav",
  "audio/mp4",
  "audio/m4a",
  "audio/x-m4a",
  "audio/ogg",
  "audio/webm",
  "video/webm",
]);

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const VIDEO_TYPES = new Set(["video/mp4", "video/quicktime", "video/webm"]);

export function extOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i + 1).toLowerCase() : "";
}

export function validateUpload(
  file: File,
  kind: "audio" | "image" | "video",
): string | null {
  const limit = FILE_LIMITS[kind];
  if (file.size <= 0) return "The file is empty.";
  if (file.size > limit) {
    return `File is too large. Maximum size is ${Math.round(limit / (1024 * 1024))} MB.`;
  }
  const ext = extOf(file.name);
  if (kind === "audio") {
    const okExt = ["mp3", "wav", "m4a", "ogg", "webm"].includes(ext);
    if (!okExt && !AUDIO_TYPES.has(file.type)) {
      return "Use an MP3, WAV, M4A, or OGG file.";
    }
  }
  if (kind === "image") {
    const okExt = ["png", "jpg", "jpeg", "webp"].includes(ext);
    if (!okExt && !IMAGE_TYPES.has(file.type)) {
      return "Use a PNG, JPG, or WEBP image.";
    }
  }
  if (kind === "video") {
    const okExt = ["mp4", "mov", "webm"].includes(ext);
    if (!okExt && !VIDEO_TYPES.has(file.type)) {
      return "Use an MP4 or MOV video.";
    }
  }
  return null;
}

export async function fileBytes(file: File): Promise<Buffer> {
  return Buffer.from(await file.arrayBuffer());
}
