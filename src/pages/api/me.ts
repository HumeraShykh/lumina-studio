import type { APIRoute } from "astro";
import {
  hasDeepgram,
  hasEasyPaisa,
  hasGemini,
  hasGoogleAuth,
  hasGroq,
  hasJazzCash,
  hasOpenAI,
  hasReplicate,
  hasRunway,
  hasVeo,
  paymentsLive,
} from "@/lib/config";
import { sql } from "@/lib/db";
import { getRequestUser } from "@/lib/session";

async function handleGET(request: Request) {
  const user = await getRequestUser(request);
  const usage = user
    ? await sql(
        "select id, tool, credits, status, detail, created_at from usage_events where user_id = $1 order by created_at desc limit 20",
        [user.id],
      )
    : [];
  const payments = user
    ? await sql(
        "select id, package_id, provider, currency, amount, credits, status, created_at from payments where user_id = $1 order by created_at desc limit 20",
        [user.id],
      )
    : [];
  return Response.json(
    {
      user,
      usage,
      payments,
      google: hasGoogleAuth(),
      demoPayments: !paymentsLive(),
      providers: {
        speech: hasGroq() || hasOpenAI() || hasDeepgram(),
        vision: hasOpenAI() || hasGemini(),
        video: hasReplicate() || hasRunway() || hasVeo(),
        jazzcash: hasJazzCash(),
        easypaisa: hasEasyPaisa(),
      },
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}


export const GET: APIRoute = ({ request }) => handleGET(request);
