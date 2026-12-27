import type { APIRoute } from "astro";
import { paymentsLive } from "@/lib/config";
import { sqlOne } from "@/lib/db";
import { assertSameOriginMutation, jsonError } from "@/lib/http";
import { markPaid } from "@/lib/payments";
import { getRequestUser } from "@/lib/session";

async function handlePOST(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;
  if (paymentsLive()) return jsonError("Test checkout is disabled while merchant keys are set.", 403);
  const user = await getRequestUser(request);
  if (!user) return jsonError("Sign in to complete checkout.", 401);
  const body = (await request.json().catch(() => null)) as { paymentId?: string } | null;
  const paymentId = body?.paymentId ?? "";
  const payment = await sqlOne<{ user_id: string; status: string }>(
    "select user_id, status from payments where id = $1",
    [paymentId],
  );
  if (!payment || payment.user_id !== user.id) return jsonError("Payment not found.", 404);
  await markPaid(paymentId, "demo");
  const updated = await sqlOne<{ credits: number }>("select credits from users where id = $1", [user.id]);
  return Response.json({ ok: true, credits: Number(updated?.credits ?? 0) });
}

export const POST: APIRoute = ({ request }) => handlePOST(request);
