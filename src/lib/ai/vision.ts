import { env, hasGemini, hasOpenAI } from "../config";
import { mockOcr } from "./mock";

export type OcrResult = {
  text: string;
  mode: "live" | "sample";
  provider: string;
};

export async function readImage(
  bytes: Buffer,
  mime: string,
  language: string,
): Promise<OcrResult> {
  const prompt = ocrPrompt(language);
  if (hasOpenAI()) return ocrOpenAI(bytes, mime, prompt);
  if (hasGemini()) return ocrGemini(bytes, mime, prompt);
  return { text: mockOcr(language), mode: "sample", provider: "sample" };
}

function ocrPrompt(language: string): string {
  const lang =
    language === "ur"
      ? "Urdu"
      : language === "ar"
        ? "Arabic"
        : language === "en"
          ? "English"
          : "the language on the page";
  return `Extract all text from this image, including printed and handwritten text. The expected language is ${lang}. Preserve reading order, line breaks, and tables as Markdown tables when a table is present. Return only the extracted text.`;
}

async function ocrOpenAI(bytes: Buffer, mime: string, prompt: string): Promise<OcrResult> {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env("OPENAI_API_KEY")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o",
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            {
              type: "image_url",
              image_url: { url: `data:${mime};base64,${bytes.toString("base64")}` },
            },
          ],
        },
      ],
      max_tokens: 2000,
    }),
  });
  if (!response.ok) throw new Error("Image reading failed. Check the OpenAI key and try again.");
  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  return {
    text: data.choices?.[0]?.message?.content?.trim() || "",
    mode: "live",
    provider: "gpt-4o",
  };
}

async function ocrGemini(bytes: Buffer, mime: string, prompt: string): Promise<OcrResult> {
  const model = env("GEMINI_MODEL") || "gemini-3.5-flash-lite";
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env("GEMINI_API_KEY")}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              { inline_data: { mime_type: mime, data: bytes.toString("base64") } },
            ],
          },
        ],
      }),
    },
  );
  if (!response.ok) throw new Error("Image reading failed. Check the Gemini key and try again.");
  const data = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("\n").trim() || "";
  return { text, mode: "live", provider: "gemini" };
}
