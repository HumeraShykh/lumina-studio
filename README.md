# Lumina Studio

Lumina Studio is an AI media workspace with four tools on one screen. New accounts get 30 free credits. When a provider key is missing, that tool runs in sample mode so the interface can be tried immediately.

## Core tools

| Tool | What it does | Credits |
| --- | --- | --- |
| Audio to Text | Transcribes uploaded audio in English, Urdu, Roman Urdu, and Arabic. | 2 |
| Image to Text OCR | Reads text from an image, including Urdu and Arabic. | 1 |
| Prompt to Video | Enhances a prompt, then generates a short video. | 10 |
| Video / YouTube to Text + SRT | Turns a video file or YouTube link into a transcript and SRT subtitles. | 3 |

Credits are checked and deducted on the server before any AI call. Failed jobs are refunded. Paid packages are billed in PKR through JazzCash or EasyPaisa. The pricing page can also show USD.

## Tech stack

- Astro SSR with TypeScript
- Tailwind CSS
- React islands for the studio, auth, and pricing UI
- Three.js WebGL hero and tilt cards
- Bidirectional scroll animations that respect `prefers-reduced-motion`
- Groq Whisper for speech, Gemini for OCR, prompt enhancement, and summaries
- Postgres in production, PGlite for local runs without `DATABASE_URL`

The host adapter is selected at build time: `@astrojs/vercel` when `VERCEL` is set, and `@astrojs/node` otherwise.

## Quick start

Free-tier keys are enough to run the live tools:

1. Create a Groq key at [https://console.groq.com/keys](https://console.groq.com/keys) and set `GROQ_API_KEY`. Speech uses Whisper Large v3 Turbo, then Whisper Large v3.
2. Create a Gemini key in [Google AI Studio](https://aistudio.google.com/apikey) and set `GEMINI_API_KEY`. Gemini handles image OCR, Enhance Prompt, and transcript summaries.

```bash
npm install
cp .env.example .env.local
# add GROQ_API_KEY and GEMINI_API_KEY
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Use **Try the demo with 30 credits**, or create an email account.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `APP_URL` | Public origin for Google sign-in, payment returns, sitemap, and robots. |
| `DATABASE_URL` | Postgres connection. Leave empty locally to use PGlite. |
| `GROQ_API_KEY` | Free-tier speech for audio and video or YouTube. |
| `GROQ_WHISPER_MODEL` | Optional Groq model. Default `whisper-large-v3-turbo`. |
| `GEMINI_API_KEY` | Free-tier OCR, Enhance Prompt, and summaries. |
| `GEMINI_MODEL` | Optional Gemini model. Default `gemini-3.5-flash-lite`. |
| `OPENAI_API_KEY` | Fallback speech, OCR, and Enhance Prompt. |
| `DEEPGRAM_API_KEY` | Fallback speech when Groq and OpenAI are unset. |
| `VIDEO_PROVIDER` | `replicate`, `runway`, `kling`, or `veo`. |
| `REPLICATE_API_TOKEN` | Live video generation. |
| `REPLICATE_VIDEO_MODEL` | Optional Replicate model. |
| `RUNWAY_API_KEY` | Live video generation. |
| `RUNWAY_MODEL` | Optional Runway model. |
| `KLING_API_KEY` | Live video generation. |
| `KLING_API_SECRET` | Kling secret paired with `KLING_API_KEY`. |
| `VEO_API_KEY` | Live video generation. Gemini can also cover Veo when set. |
| `VEO_MODEL` | Optional Veo model. |
| `GOOGLE_CLIENT_ID` | Google sign-in. |
| `GOOGLE_CLIENT_SECRET` | Google sign-in secret. Redirect URI: `{APP_URL}/api/auth/google/callback`. |
| `JAZZCASH_MERCHANT_ID` | JazzCash merchant ID. |
| `JAZZCASH_PASSWORD` | JazzCash merchant password. Server only. |
| `JAZZCASH_INTEGRITY_SALT` | JazzCash integrity salt. |
| `JAZZCASH_SANDBOX` | `true` for sandbox. Set `false` for live charges. |
| `EASYPAISA_STORE_ID` | EasyPaisa store ID. |
| `EASYPAISA_HASH_KEY` | EasyPaisa hash key. |
| `EASYPAISA_SANDBOX` | `true` for staging. Set `false` for live charges. |

Leave a key empty to keep that feature in sample mode. Payment return URL: `{APP_URL}/api/payments/return`. Webhook URL: `{APP_URL}/api/payments/webhook`.

## Local development

```bash
npm install
cp .env.example .env.local
npm run dev
```

```bash
npm run build
npm start
```

`npm start` serves the Node build on port 3000. Without `DATABASE_URL`, the same schema in `migrations/` is applied to a local PGlite database under `.pglite/`.

## Vercel deployment

1. Push this repository to GitHub and import it in Vercel.
2. Keep the Astro framework preset. `vercel.json` sets the framework and runs `npm run build`.
3. Add a Postgres database and set `DATABASE_URL`. The build applies pending migrations.
4. Set `APP_URL` to the live HTTPS origin.
5. Add `GROQ_API_KEY` and `GEMINI_API_KEY` for the free-tier tools. Add the other keys from the table when you want those providers live.
6. Set the Google redirect URI to `{APP_URL}/api/auth/google/callback`.
7. Set JazzCash and EasyPaisa return and webhook URLs to that origin.
8. Deploy. On Vercel, the build uses `@astrojs/vercel`.

JazzCash and EasyPaisa settle in PKR. With live JazzCash keys, checkout asks for the JazzCash mobile number and the last 6 digits of the CNIC. Credits are added only after the payment is confirmed.

## Security notes

- Credit checks, file-size limits, and rate limits run on the server.
- YouTube links are accepted only from YouTube hosts.
- Session cookies are HTTP-only.
- Sample mode never calls a paid API.
