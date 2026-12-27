const HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
  "www.youtu.be",
]);

export function youtubeId(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (!HOSTS.has(url.hostname.toLowerCase())) return null;
  if (url.hostname.toLowerCase().includes("youtu.be")) {
    const id = url.pathname.split("/").filter(Boolean)[0] ?? "";
    return validId(id) ? id : null;
  }
  const v = url.searchParams.get("v") ?? "";
  if (validId(v)) return v;
  const parts = url.pathname.split("/").filter(Boolean);
  if ((parts[0] === "shorts" || parts[0] === "embed" || parts[0] === "live") && validId(parts[1] ?? "")) {
    return parts[1];
  }
  return null;
}

function validId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{11}$/.test(id);
}

export async function fetchYoutubeCaptions(videoId: string): Promise<{ start: number; end: number; text: string }[]> {
  const languages = ["en", "ur", "ar", "en-US"];
  for (const lang of languages) {
    const segments = await fetchTrack(videoId, lang);
    if (segments.length) return segments;
  }
  const auto = await fetchTrack(videoId, "en", true);
  if (auto.length) return auto;
  return fetchFromWatchPage(videoId);
}

async function fetchFromWatchPage(videoId: string) {
  const response = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
    headers: { "User-Agent": "Mozilla/5.0 LuminaStudio/1.0", "Accept-Language": "en" },
    redirect: "manual",
  });
  if (!response.ok) return [];
  const html = await response.text();
  const match = html.match(/"captionTracks":(\[.*?\])/);
  if (!match) return [];
  try {
    const tracks = JSON.parse(match[1]) as { baseUrl?: string; languageCode?: string }[];
    const track = tracks.find((item) => item.languageCode === "en") || tracks[0];
    if (!track?.baseUrl) return [];
    const captionUrl = new URL(track.baseUrl);
    if (!captionUrl.hostname.endsWith("youtube.com")) return [];
    captionUrl.searchParams.set("fmt", "json3");
    const captions = await fetch(captionUrl, { redirect: "manual" });
    if (!captions.ok) return [];
    const text = await captions.text();
    if (!text.trim().startsWith("{")) return [];
    const data = JSON.parse(text) as {
      events?: { tStartMs?: number; dDurationMs?: number; segs?: { utf8?: string }[] }[];
    };
    return (data.events ?? [])
      .map((event) => {
        const start = (event.tStartMs ?? 0) / 1000;
        const end = start + (event.dDurationMs ?? 2000) / 1000;
        const line = (event.segs ?? []).map((seg) => seg.utf8 ?? "").join("").replace(/\n/g, " ").trim();
        return { start, end, text: line };
      })
      .filter((segment) => segment.text);
  } catch {
    return [];
  }
}

async function fetchTrack(videoId: string, lang: string, auto = false) {
  const params = new URLSearchParams({ v: videoId, lang, fmt: "json3" });
  if (auto) params.set("kind", "asr");
  const response = await fetch(`https://www.youtube.com/api/timedtext?${params}`, {
    headers: { "User-Agent": "LuminaStudio/1.0" },
    redirect: "manual",
  });
  if (!response.ok) return [];
  const text = await response.text();
  if (!text.trim().startsWith("{")) return [];
  try {
    const data = JSON.parse(text) as {
      events?: { tStartMs?: number; dDurationMs?: number; segs?: { utf8?: string }[] }[];
    };
    return (data.events ?? [])
      .map((event) => {
        const start = (event.tStartMs ?? 0) / 1000;
        const end = start + (event.dDurationMs ?? 2000) / 1000;
        const line = (event.segs ?? []).map((seg) => seg.utf8 ?? "").join("").replace(/\n/g, " ").trim();
        return { start, end, text: line };
      })
      .filter((segment) => segment.text);
  } catch {
    return [];
  }
}
