export const APP_NAME = "Lumina Studio";

export const CREDIT_COSTS = {
  audio: 2,
  ocr: 1,
  videoText: 3,
  videoGen: 10,
} as const;

export type ToolId = keyof typeof CREDIT_COSTS;

export const PACKAGES = {
  free: {
    id: "free",
    name: "Free",
    credits: 30,
    usd: 0,
    pkr: 0,
    blurb: "One-time trial for every new account.",
  },
  starter: {
    id: "starter",
    name: "Starter",
    credits: 200,
    usd: 9,
    pkr: 2499,
    blurb: "200 credits each month for regular transcripts and OCR.",
  },
  pro: {
    id: "pro",
    name: "Pro",
    credits: 800,
    usd: 29,
    pkr: 7999,
    blurb: "800 credits each month, with room for video generation.",
    popular: true,
  },
  agency: {
    id: "agency",
    name: "Agency",
    credits: 3000,
    usd: 79,
    pkr: 21999,
    blurb: "3,000 credits each month plus priority processing.",
  },
} as const;

export type PackageId = keyof typeof PACKAGES;

export const FILE_LIMITS = {
  audio: 25 * 1024 * 1024,
  image: 10 * 1024 * 1024,
  video: 40 * 1024 * 1024,
} as const;

export function env(name: string): string {
  return process.env[name]?.trim() ?? "";
}

export function hasOpenAI() {
  return env("OPENAI_API_KEY") !== "";
}
export function hasGroq() {
  return env("GROQ_API_KEY") !== "";
}
export function hasDeepgram() {
  return env("DEEPGRAM_API_KEY") !== "";
}
export function hasGemini() {
  return env("GEMINI_API_KEY") !== "";
}
export function hasReplicate() {
  return env("REPLICATE_API_TOKEN") !== "";
}
export function hasRunway() {
  return env("RUNWAY_API_KEY") !== "";
}
export function hasKling() {
  return env("KLING_API_KEY") !== "" && env("KLING_API_SECRET") !== "";
}
export function hasVeo() {
  return env("VEO_API_KEY") !== "" || env("GEMINI_API_KEY") !== "";
}
export function hasGoogleAuth() {
  return env("GOOGLE_CLIENT_ID") !== "" && env("GOOGLE_CLIENT_SECRET") !== "";
}
export function hasJazzCash() {
  return (
    env("JAZZCASH_MERCHANT_ID") !== "" &&
    env("JAZZCASH_PASSWORD") !== "" &&
    env("JAZZCASH_INTEGRITY_SALT") !== ""
  );
}
export function hasEasyPaisa() {
  return env("EASYPAISA_STORE_ID") !== "" && env("EASYPAISA_HASH_KEY") !== "";
}
export function paymentsLive() {
  return hasJazzCash() || hasEasyPaisa();
}

export function appOrigin(request: Request): string {
  const configured = env("APP_URL").replace(/\/$/, "");
  if (configured) return configured;
  const url = new URL(request.url);
  return url.origin;
}
