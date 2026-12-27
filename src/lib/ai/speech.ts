import { env, hasDeepgram, hasGroq, hasOpenAI } from "../config";
import { languageHint, type Segment } from "../transcript";
import { mockAudioSegments } from "./mock";

export type SpeechResult = {
  segments: Segment[];
  language: string;
  mode: "live" | "sample";
  provider: string;
};

export async function transcribeAudio(
  bytes: Buffer,
  filename: string,
  mime: string,
  language: string,
): Promise<SpeechResult> {
  if (hasGroq()) {
    return transcribeGroq(bytes, filename, mime, language);
  }
  if (hasOpenAI()) {
    return transcribeOpenAI(bytes, filename, mime, language);
  }
  if (hasDeepgram()) {
    return transcribeDeepgram(bytes, mime, language);
  }
  return {
    segments: mockAudioSegments(language),
    language: language === "auto" ? "en" : language,
    mode: "sample",
    provider: "sample",
  };
}

async function transcribeGroq(
  bytes: Buffer,
  filename: string,
  mime: string,
  language: string,
): Promise<SpeechResult> {
  const preferred = env("GROQ_WHISPER_MODEL") || "whisper-large-v3-turbo";
  try {
    return await groqRequest(bytes, filename, mime, language, preferred);
  } catch (error) {
    if (preferred !== "whisper-large-v3") {
      return groqRequest(bytes, filename, mime, language, "whisper-large-v3");
    }
    throw error;
  }
}

async function groqRequest(
  bytes: Buffer,
  filename: string,
  mime: string,
  language: string,
  model: string,
): Promise<SpeechResult> {
  const form = new FormData();
  form.set("file", new Blob([new Uint8Array(bytes)], { type: mime || "application/octet-stream" }), filename || "audio.webm");
  form.set("model", model);
  form.set("response_format", "verbose_json");
  form.append("timestamp_granularities[]", "segment");
  const hint = languageHint(language);
  if (hint) form.set("language", hint);
  if (language === "roman-ur") {
    form.set("prompt", "Transcribe in Roman Urdu using Latin letters.");
  }
  const response = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${env("GROQ_API_KEY")}` },
    body: form,
  });
  if (!response.ok) {
    throw new Error("Speech recognition failed. Check the Groq key and try again.");
  }
  const data = (await response.json()) as {
    text?: string;
    language?: string;
    segments?: { start: number; end: number; text: string }[];
  };
  const segments =
    data.segments?.map((segment) => ({
      start: segment.start,
      end: segment.end,
      text: segment.text.trim(),
    })) ?? [{ start: 0, end: 0, text: data.text?.trim() || "" }];
  return {
    segments: segments.filter((segment) => segment.text),
    language: data.language || language,
    mode: "live",
    provider: model,
  };
}

async function transcribeOpenAI(
  bytes: Buffer,
  filename: string,
  mime: string,
  language: string,
): Promise<SpeechResult> {
  const form = new FormData();
  form.set("file", new Blob([new Uint8Array(bytes)], { type: mime || "application/octet-stream" }), filename || "audio.webm");
  form.set("model", "whisper-1");
  form.set("response_format", "verbose_json");
  const hint = languageHint(language);
  if (hint) form.set("language", hint);
  if (language === "roman-ur") {
    form.set("prompt", "Transcribe in Roman Urdu using Latin letters.");
  }
  const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${env("OPENAI_API_KEY")}` },
    body: form,
  });
  if (!response.ok) {
    throw new Error("Speech recognition failed. Check the OpenAI key and try again.");
  }
  const data = (await response.json()) as {
    text?: string;
    language?: string;
    segments?: { start: number; end: number; text: string }[];
  };
  const segments =
    data.segments?.map((segment) => ({
      start: segment.start,
      end: segment.end,
      text: segment.text.trim(),
    })) ?? [{ start: 0, end: 0, text: data.text?.trim() || "" }];
  return {
    segments: segments.filter((segment) => segment.text),
    language: data.language || language,
    mode: "live",
    provider: "openai-whisper",
  };
}

async function transcribeDeepgram(
  bytes: Buffer,
  mime: string,
  language: string,
): Promise<SpeechResult> {
  const params = new URLSearchParams({
    model: "nova-2",
    smart_format: "true",
    punctuate: "true",
    utterances: "true",
  });
  const hint = languageHint(language);
  if (hint) params.set("language", hint);
  else params.set("detect_language", "true");
  const response = await fetch(`https://api.deepgram.com/v1/listen?${params}`, {
    method: "POST",
    headers: {
      Authorization: `Token ${env("DEEPGRAM_API_KEY")}`,
      "Content-Type": mime || "application/octet-stream",
    },
    body: new Uint8Array(bytes),
  });
  if (!response.ok) {
    throw new Error("Speech recognition failed. Check the Deepgram key and try again.");
  }
  const data = (await response.json()) as {
    results?: {
      channels?: { detected_language?: string; alternatives?: { transcript?: string }[] }[];
      utterances?: { start: number; end: number; transcript: string }[];
    };
  };
  const utterances = data.results?.utterances ?? [];
  const transcript = data.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? "";
  const segments =
    utterances.length > 0
      ? utterances.map((item) => ({
          start: item.start,
          end: item.end,
          text: item.transcript.trim(),
        }))
      : [{ start: 0, end: 0, text: transcript }];
  return {
    segments: segments.filter((segment) => segment.text),
    language: data.results?.channels?.[0]?.detected_language || language,
    mode: "live",
    provider: "deepgram",
  };
}
