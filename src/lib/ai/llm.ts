import { env, hasGemini, hasOpenAI } from "../config";
import { enhanceLocally } from "./mock";

export async function enhancePrompt(idea: string): Promise<{ prompt: string; mode: "live" | "sample" }> {
  const instruction = `Turn this short video idea into one detailed cinematic video prompt. Include subject, setting, camera movement, lighting, and mood. Keep it under 80 words. Do not add quotation marks.\n\nIdea: ${idea}`;
  if (hasOpenAI()) {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env("OPENAI_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [{ role: "user", content: instruction }],
        max_tokens: 220,
      }),
    });
    if (!response.ok) throw new Error("Prompt enhancement failed. Try again.");
    const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    const prompt = data.choices?.[0]?.message?.content?.trim();
    if (prompt) return { prompt, mode: "live" };
  }
  if (hasGemini()) {
    const model = env("GEMINI_MODEL") || "gemini-3.5-flash-lite";
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env("GEMINI_API_KEY")}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: instruction }] }] }),
      },
    );
    if (!response.ok) throw new Error("Prompt enhancement failed. Try again.");
    const data = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const prompt = data.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("").trim();
    if (prompt) return { prompt, mode: "live" };
  }
  return { prompt: enhanceLocally(idea), mode: "sample" };
}

export async function summarizeText(text: string): Promise<string[]> {
  const instruction = `Summarize this transcript in 4 short bullet points. Return only the bullets, one per line, starting with "- ".\n\n${text.slice(0, 6000)}`;
  if (hasOpenAI() || hasGemini()) {
    try {
      const enhanced = await enhanceLike(instruction);
      const bullets = enhanced
        .split("\n")
        .map((line) => line.replace(/^[-*]\s*/, "").trim())
        .filter(Boolean)
        .slice(0, 6);
      if (bullets.length) return bullets;
    } catch {
      // Fall through to a local summary.
    }
  }
  return [];
}

async function enhanceLike(instruction: string): Promise<string> {
  if (hasOpenAI()) {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env("OPENAI_API_KEY")}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [{ role: "user", content: instruction }],
        max_tokens: 300,
      }),
    });
    if (!response.ok) throw new Error("summary failed");
    const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    return data.choices?.[0]?.message?.content?.trim() || "";
  }
  const model = env("GEMINI_MODEL") || "gemini-3.5-flash-lite";
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env("GEMINI_API_KEY")}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: instruction }] }] }),
    },
  );
  if (!response.ok) throw new Error("summary failed");
  const data = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  return data.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("").trim() || "";
}
