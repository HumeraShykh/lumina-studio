export type Segment = {
  start: number;
  end: number;
  text: string;
};

export function formatTimestamp(seconds: number): string {
  const total = Math.max(0, seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = Math.floor(total % 60);
  const ms = Math.round((total - Math.floor(total)) * 1000);
  const pad = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms, 3)}`;
}

export function clock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function segmentsToSrt(segments: Segment[]): string {
  return segments
    .map((segment, index) => {
      return `${index + 1}\n${formatTimestamp(segment.start)} --> ${formatTimestamp(segment.end)}\n${segment.text.trim()}\n`;
    })
    .join("\n");
}

export function withTimestamps(segments: Segment[]): string {
  return segments.map((segment) => `[${clock(segment.start)}] ${segment.text.trim()}`).join("\n");
}

export function plainText(segments: Segment[]): string {
  return segments.map((segment) => segment.text.trim()).filter(Boolean).join(" ");
}

export function summarizeBullets(text: string): string[] {
  const sentences = text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?۔])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 24);
  const picked = sentences.slice(0, 5);
  if (picked.length === 0 && text.trim()) return [text.trim().slice(0, 180)];
  return picked;
}

export function languageHint(language: string): string | undefined {
  if (!language || language === "auto") return undefined;
  if (language === "roman-ur") return "ur";
  if (language === "en" || language === "ur" || language === "ar") return language;
  return undefined;
}
