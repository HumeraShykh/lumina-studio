"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { refreshAccount } from "@/components/navbar";
import { TOOLS, type StudioTool } from "@/lib/tools";

type Result = {
  text?: string;
  timestamped?: string;
  srt?: string;
  summary?: string[];
  mode?: string;
  videoUrl?: string;
};

export function Studio({ tool }: { tool: StudioTool }) {
  const [language, setLanguage] = useState("auto");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [showTimes, setShowTimes] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [aspect, setAspect] = useState<"16:9" | "9:16" | "1:1">("16:9");
  const [duration, setDuration] = useState(4);
  const [youtube, setYoutube] = useState("");
  const [recording, setRecording] = useState(false);
  const [sampleNote, setSampleNote] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const onFile = useCallback(
    async (file: File) => {
      setError("");
      setBusy(true);
      setResult(null);
      try {
        const form = new FormData();
        form.set("file", file);
        form.set("language", language);
        const endpoint =
          tool === "audio" ? "/api/tools/audio" : tool === "ocr" ? "/api/tools/ocr" : "/api/tools/video-text";
        const response = await fetch(endpoint, { method: "POST", body: form });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Something went wrong.");
        setResult(data);
        setSampleNote(data.mode === "sample");
        refreshAccount();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong.");
      } finally {
        setBusy(false);
      }
    },
    [language, tool],
  );

  useEffect(() => {
    if (tool !== "ocr") return;
    const onPaste = (event: ClipboardEvent) => {
      const item = [...(event.clipboardData?.items ?? [])].find((entry) => entry.type.startsWith("image/"));
      const file = item?.getAsFile();
      if (file) void onFile(file);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [onFile, tool]);

  async function toggleRecord() {
    if (recording) {
      recorder.current?.stop();
      setRecording(false);
      return;
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const media = new MediaRecorder(stream);
    chunks.current = [];
    media.ondataavailable = (event) => {
      if (event.data.size) chunks.current.push(event.data);
    };
    media.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      const blob = new Blob(chunks.current, { type: media.mimeType || "audio/webm" });
      void onFile(new File([blob], "recording.webm", { type: blob.type }));
    };
    recorder.current = media;
    media.start();
    setRecording(true);
  }

  async function runYoutube() {
    setError("");
    setBusy(true);
    setResult(null);
    try {
      const form = new FormData();
      form.set("youtube", youtube);
      form.set("language", language);
      const response = await fetch("/api/tools/video-text", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not read that video.");
      setResult(data);
      setSampleNote(data.mode === "sample");
      refreshAccount();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read that video.");
    } finally {
      setBusy(false);
    }
  }

  async function enhance() {
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/tools/enhance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idea: prompt }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not enhance the prompt.");
      setPrompt(data.prompt);
      setSampleNote(data.mode === "sample");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not enhance the prompt.");
    } finally {
      setBusy(false);
    }
  }

  async function generate() {
    setError("");
    setBusy(true);
    setProgress(8);
    setResult(null);
    try {
      const response = await fetch("/api/tools/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, aspect, duration }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not start video generation.");
      refreshAccount();
      for (let i = 0; i < 80; i++) {
        await new Promise((resolve) => setTimeout(resolve, 700));
        const poll = await fetch(`/api/tools/video/${data.jobId}`);
        const job = await poll.json();
        if (!poll.ok) throw new Error(job.error || "Video job failed.");
        setProgress(job.progress || 10);
        if (job.status === "error") throw new Error(job.error || "Video generation failed.");
        if (job.status === "done") {
          const bytes = Uint8Array.from(atob(job.video), (char) => char.charCodeAt(0));
          const url = URL.createObjectURL(new Blob([bytes], { type: "video/mp4" }));
          setResult({ videoUrl: url, mode: job.mode });
          setSampleNote(job.mode === "sample");
          setProgress(100);
          return;
        }
      }
      throw new Error("Video generation timed out.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Video generation failed.");
    } finally {
      setBusy(false);
    }
  }

  const display = showTimes && result?.timestamped ? result.timestamped : result?.text;
  const accept =
    tool === "audio"
      ? "audio/mpeg,audio/wav,audio/mp4,audio/ogg,.mp3,.wav,.m4a,.ogg"
      : tool === "ocr"
        ? "image/png,image/jpeg,image/webp"
        : "video/mp4,video/quicktime,.mp4,.mov";

  return (
    <section className="mx-auto w-full max-w-6xl px-4 pb-16">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {TOOLS.map((item) => (
          <a
            key={item.id}
            href={item.href}
            className={`rounded-2xl border px-4 py-4 transition ${
              item.id === tool
                ? "border-green bg-green text-paper shadow-sm"
                : "border-line bg-card hover:-translate-y-0.5 hover:border-green/40 text-ink"
            }`}
          >
            <div className="font-medium">{item.label}</div>
            <div className={`mt-1 text-sm ${item.id === tool ? "text-paper/80" : "text-muted"}`}>
              {item.hint} · {item.cost} {item.cost === 1 ? "credit" : "credits"}
            </div>
          </a>
        ))}
      </div>

      <div className="glass mt-6 rounded-3xl p-4 sm:p-6">
        {tool !== "video" && (
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <label className="text-sm text-muted" htmlFor="language">
              Language
            </label>
            <select
              id="language"
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
              className="rounded-full border border-line bg-paper px-3 py-1.5 text-sm"
            >
              <option value="auto">Auto-detect</option>
              <option value="en">English</option>
              {(tool === "audio" || tool === "captions") && <option value="roman-ur">Roman Urdu</option>}
              <option value="ur">Urdu</option>
              <option value="ar">Arabic</option>
            </select>
          </div>
        )}

        {tool === "video" ? (
          <div>
            <textarea
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              rows={5}
              placeholder="A quiet tea stall in Lahore at dusk, steam rising from cups"
              className="w-full resize-none rounded-2xl border border-line bg-paper px-4 py-3 outline-none focus:border-green"
            />
            <div className="mt-3 flex flex-wrap gap-2">
              {(["16:9", "9:16", "1:1"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setAspect(value)}
                  className={`rounded-full px-3 py-1.5 text-sm ${aspect === value ? "bg-ink text-paper" : "border border-line"}`}
                >
                  {value}
                </button>
              ))}
              <select
                value={duration}
                onChange={(event) => setDuration(Number(event.target.value))}
                className="rounded-full border border-line bg-paper px-3 py-1.5 text-sm"
              >
                <option value={4}>4 seconds</option>
                <option value={6}>6 seconds</option>
                <option value={8}>8 seconds</option>
              </select>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={enhance}
                disabled={busy || prompt.trim().length < 3}
                className="rounded-full border border-line px-4 py-2 text-sm font-medium disabled:opacity-50"
              >
                Enhance Prompt
              </button>
              <button
                type="button"
                onClick={generate}
                disabled={busy || prompt.trim().length < 3}
                className="rounded-full bg-green px-4 py-2 text-sm font-medium text-paper disabled:opacity-50"
              >
                Generate video · 10 credits
              </button>
            </div>
            <p className="mt-3 text-sm text-muted">
              Free accounts get a short clip with a Lumina Studio watermark.
            </p>
          </div>
        ) : (
          <div>
            <button
              type="button"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const file = event.dataTransfer.files[0];
                if (file) void onFile(file);
              }}
              onClick={() => fileRef.current?.click()}
              className="flex min-h-44 w-full flex-col items-center justify-center rounded-2xl border border-dashed border-green/40 bg-paper px-4 text-center"
            >
              <span className="font-medium">
                {tool === "ocr" ? "Drop an image, or paste with Ctrl+V" : "Drop a file here, or click to upload"}
              </span>
              <span className="mt-1 text-sm text-muted">
                {tool === "audio" && "MP3, WAV, M4A, OGG"}
                {tool === "ocr" && "PNG, JPG, WEBP"}
                {tool === "captions" && "MP4 or MOV"}
              </span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept={accept}
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void onFile(file);
              }}
            />
            {tool === "audio" && (
              <button
                type="button"
                onClick={() => void toggleRecord()}
                className="mt-3 rounded-full border border-line px-4 py-2 text-sm"
              >
                {recording ? "Stop recording" : "Record from microphone"}
              </button>
            )}
            {tool === "captions" && (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  value={youtube}
                  onChange={(event) => setYoutube(event.target.value)}
                  placeholder="Or paste a YouTube URL"
                  className="flex-1 rounded-full border border-line bg-paper px-4 py-2 text-sm outline-none focus:border-green"
                />
                <button
                  type="button"
                  onClick={() => void runYoutube()}
                  disabled={busy || !youtube.trim()}
                  className="rounded-full bg-green px-4 py-2 text-sm font-medium text-paper disabled:opacity-50"
                >
                  Get transcript · 3 credits
                </button>
              </div>
            )}
          </div>
        )}

        {busy && (
          <div className="mt-5">
            <div className="h-2 overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full bg-green transition-all"
                style={{ width: `${tool === "video" ? progress : 70}%` }}
              />
            </div>
            <p className="mt-2 text-sm text-muted">
              {tool === "video" ? `Generating… ${progress}%` : "Working…"}
            </p>
          </div>
        )}
        {error && <p className="mt-4 text-sm text-red-700">{error}</p>}
        {sampleNote && (
          <p className="mt-4 rounded-xl bg-gold/10 px-3 py-2 text-sm text-ink">
            Sample data is showing because a live API key is not set. The layout and credits still work.
          </p>
        )}
      </div>

      {result && (
        <div className="glass mt-4 rounded-3xl p-4 sm:p-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-2xl">Result</h2>
            <div className="flex flex-wrap gap-2">
              {result.timestamped && (
                <button
                  type="button"
                  onClick={() => setShowTimes((value) => !value)}
                  className="rounded-full border border-line px-3 py-1.5 text-sm"
                >
                  {showTimes ? "Hide timestamps" : "Show timestamps"}
                </button>
              )}
              {display && (
                <button
                  type="button"
                  onClick={() => navigator.clipboard.writeText(display)}
                  className="rounded-full border border-line px-3 py-1.5 text-sm"
                >
                  Copy
                </button>
              )}
              {display && (
                <button type="button" onClick={() => download("transcript.txt", display)} className="rounded-full border border-line px-3 py-1.5 text-sm">
                  TXT
                </button>
              )}
              {display && (
                <button
                  type="button"
                  onClick={() => void downloadPdf(display)}
                  className="rounded-full border border-line px-3 py-1.5 text-sm"
                >
                  PDF
                </button>
              )}
              {result.srt && (
                <button type="button" onClick={() => download("subtitles.srt", result.srt || "")} className="rounded-full border border-line px-3 py-1.5 text-sm">
                  SRT
                </button>
              )}
              {result.videoUrl && (
                <a href={result.videoUrl} download="lumina-studio.mp4" className="rounded-full bg-green px-3 py-1.5 text-sm text-paper">
                  Download MP4
                </a>
              )}
            </div>
          </div>
          {result.summary && (
            <ul className="mb-4 list-disc space-y-1 pl-5 text-sm">
              {result.summary.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
          {result.videoUrl ? (
            <video src={result.videoUrl} controls className="w-full rounded-2xl bg-black" />
          ) : (
            <pre className="whitespace-pre-wrap font-sans text-[15px] leading-7">{display}</pre>
          )}
        </div>
      )}
    </section>
  );
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

async function downloadPdf(text: string) {
  const response = await fetch("/api/export/pdf", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: "Lumina Studio", text }),
  });
  if (!response.ok) return;
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "lumina-studio.pdf";
  link.click();
  URL.revokeObjectURL(url);
}
