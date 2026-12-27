import type { APIRoute } from "astro";
import { sqlOne } from "@/lib/db";
import { assertSameOriginMutation, clientIp, jsonError } from "@/lib/http";
import { hasJazzCash } from "@/lib/config";
import { chargeJazzCashWallet, markPaid } from "@/lib/payments";
import { rateLimit } from "@/lib/rate-limit";
import { getRequestUser } from "@/lib/session";

async function handlePOST(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;
  const user = await getRequestUser(request);
  if (!user) return jsonError("Sign in to pay with JazzCash.", 401);
  if (!hasJazzCash()) return jsonError("JazzCash is not configured.", 503);
  if (!(await rateLimit(`jazz:${user.id}:${clientIp(request)}`, 8, 15 * 60 * 1000))) {
    return jsonError("Too many payment attempts. Try again later.", 429);
  }
  const body = (await request.json().catch(() => null)) as {
    paymentId?: string;
    mobile?: string;
    cnic?: string;
  } | null;
  const paymentId = body?.paymentId ?? "";
  const payment = await sqlOne<{
    id: string;
    user_id: string;
    amount: number;
    status: string;
    provider: string;
  }>("select id, user_id, amount, status, provider from payments where id = $1", [paymentId]);
  if (!payment || payment.user_id !== user.id || payment.provider !== "jazzcash") {
    return jsonError("Payment not found.", 404);
  }
  if (payment.status === "paid") {
    const credits = await sqlOne<{ credits: number }>("select credits from users where id = $1", [user.id]);
    return Response.json({ ok: true, credits: Number(credits?.credits ?? 0) });
  }
  if (payment.status !== "pending") return jsonError("This payment can no longer be completed.", 409);

  const charged = await chargeJazzCashWallet({
    paymentId: payment.id,
    amountPkr: Number(payment.amount),
    mobile: body?.mobile?.trim() ?? "",
    cnic: body?.cnic?.trim() ?? "",
  });
  if (!charged.ok) return jsonError(charged.error, 402);
  await markPaid(payment.id, charged.ref);
  const credits = await sqlOne<{ credits: number }>("select credits from users where id = $1", [user.id]);
  return Response.json({ ok: true, credits: Number(credits?.credits ?? 0) });
}

export const POST: APIRoute = ({ request }) => handlePOST(request);
