import type { APIRoute } from "astro";
import { env } from "@/lib/config";
import { sqlOne } from "@/lib/db";
import { inquireJazzCash, markPaid, verifyEasyPaisaCallback, verifyJazzCash } from "@/lib/payments";

async function handlePOST(request: Request) {
  const contentType = request.headers.get("content-type") || "";
  const fields: Record<string, string> = {};
  if (contentType.includes("application/json")) {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    for (const [key, value] of Object.entries(body)) fields[key] = String(value ?? "");
  } else {
    const form = await request.formData();
    for (const [key, value] of form.entries()) fields[key] = String(value);
  }

  if (fields.pp_SecureHash) {
    if (!verifyJazzCash(fields) || fields.pp_ResponseCode !== "000") {
      return Response.json({ ok: false }, { status: 401 });
    }
    const payment = await sqlOne<{ id: string; amount: number; txn_ref: string | null }>(
      "select id, amount, txn_ref from payments where id = $1 or txn_ref = $2",
      [fields.ppmpf_1 || "", fields.pp_TxnRefNo || ""],
    );
    if (!payment) return Response.json({ ok: false }, { status: 404 });
    if (fields.pp_Amount && Number(fields.pp_Amount) !== Math.round(Number(payment.amount) * 100)) {
      return Response.json({ ok: false }, { status: 409 });
    }
    if (payment.txn_ref && !(await inquireJazzCash(payment.txn_ref))) {
      return Response.json({ ok: false }, { status: 409 });
    }
    await markPaid(payment.id, fields.pp_TxnRefNo || "jazzcash");
    return Response.json({ ok: true });
  }

  if (!verifyEasyPaisaCallback(fields)) {
    return Response.json({ ok: false }, { status: 401 });
  }
  const status = (fields.status || "").toLowerCase();
  if (status !== "success" && fields.responseCode !== "0000") {
    return Response.json({ ok: false }, { status: 409 });
  }
  const payment = await sqlOne<{ id: string; provider: string; amount: number }>(
    "select id, provider, amount from payments where id = $1",
    [fields.orderRefNum || fields.orderRefNumber || ""],
  );
  if (!payment || payment.provider !== "easypaisa") {
    return Response.json({ ok: false }, { status: 404 });
  }
  if (fields.storeId && fields.storeId !== env("EASYPAISA_STORE_ID")) {
    return Response.json({ ok: false }, { status: 401 });
  }
  if (fields.amount && Number(fields.amount) !== Number(payment.amount)) {
    return Response.json({ ok: false }, { status: 409 });
  }
  await markPaid(payment.id, fields.transactionId || "easypaisa");
  return Response.json({ ok: true });
}

export const POST: APIRoute = ({ request }) => handlePOST(request);
