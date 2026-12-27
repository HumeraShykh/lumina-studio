import type { APIRoute } from "astro";
import { appOrigin, env } from "@/lib/config";
import { sqlOne } from "@/lib/db";
import { inquireJazzCash, markPaid, verifyEasyPaisaCallback, verifyJazzCash } from "@/lib/payments";

async function handlePOST(request: Request) {
  const origin = appOrigin(request);
  const form = await request.formData();
  const fields: Record<string, string> = {};
  for (const [key, value] of form.entries()) fields[key] = String(value);

  if (fields.pp_SecureHash) {
    const paid = await settleJazzCash(fields);
    return Response.redirect(`${origin}${paid ? "/account?paid=1" : "/pricing?paid=0"}`, 303);
  }

  if (fields.auth_token) {
    return confirmEasyPaisa(origin, fields.auth_token);
  }

  const paid = await settleEasyPaisa(fields);
  return Response.redirect(`${origin}${paid ? "/account?paid=1" : "/pricing?paid=0"}`, 303);
}

async function handleGET(request: Request) {
  const origin = appOrigin(request);
  const url = new URL(request.url);
  const authToken = url.searchParams.get("auth_token") ?? "";
  if (authToken) return confirmEasyPaisa(origin, authToken);

  const fields: Record<string, string> = {};
  url.searchParams.forEach((value, key) => {
    fields[key] = value;
  });
  if (fields.pp_SecureHash) {
    const paid = await settleJazzCash(fields);
    return Response.redirect(`${origin}${paid ? "/account?paid=1" : "/pricing?paid=0"}`, 303);
  }
  const paid = await settleEasyPaisa(fields);
  return Response.redirect(`${origin}${paid ? "/account?paid=1" : "/pricing"}`, 303);
}

async function settleJazzCash(fields: Record<string, string>): Promise<boolean> {
  if (!verifyJazzCash(fields) || fields.pp_ResponseCode !== "000") return false;
  const paymentId = fields.ppmpf_1 || "";
  const payment = await sqlOne<{ id: string; amount: number; txn_ref: string | null; status: string }>(
    "select id, amount, txn_ref, status from payments where id = $1 or txn_ref = $2",
    [paymentId, fields.pp_TxnRefNo || ""],
  );
  if (!payment) return false;
  if (fields.pp_Amount && Number(fields.pp_Amount) !== Math.round(Number(payment.amount) * 100)) {
    return false;
  }
  if (payment.txn_ref) {
    const inquired = await inquireJazzCash(payment.txn_ref);
    if (!inquired) return false;
  }
  return markPaid(payment.id, fields.pp_RetreivalReferenceNo || fields.pp_TxnRefNo || "jazzcash");
}

async function settleEasyPaisa(fields: Record<string, string>): Promise<boolean> {
  if (!verifyEasyPaisaCallback(fields)) return false;
  const status = (fields.status || fields.transaction_status || "").toLowerCase();
  const paid = status === "success" || fields.responseCode === "0000" || fields.desc === "0000";
  if (!paid) return false;
  const paymentId = fields.orderRefNum || fields.orderRefNumber || "";
  const payment = await sqlOne<{ id: string; amount: number; provider: string }>(
    "select id, amount, provider from payments where id = $1",
    [paymentId],
  );
  if (!payment || payment.provider !== "easypaisa") return false;
  if (fields.amount && Number(fields.amount) !== Number(payment.amount)) return false;
  if (fields.storeId && fields.storeId !== env("EASYPAISA_STORE_ID")) return false;
  return markPaid(payment.id, fields.transactionId || "easypaisa");
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function confirmEasyPaisa(origin: string, authToken: string) {
  if (!/^[A-Za-z0-9._-]{8,200}$/.test(authToken)) {
    return Response.redirect(`${origin}/pricing?paid=0`, 303);
  }
  const sandbox = env("EASYPAISA_SANDBOX") !== "false";
  const action = sandbox
    ? "https://easypaystg.easypaisa.com.pk/easypay/Confirm.jsf"
    : "https://easypay.easypaisa.com.pk/easypay/Confirm.jsf";
  const postBack = `${origin}/api/payments/return`;
  const html = `<!doctype html><html><body>
<form id="confirm" method="post" action="${escapeHtml(action)}">
<input type="hidden" name="auth_token" value="${escapeHtml(authToken)}">
<input type="hidden" name="postBackURL" value="${escapeHtml(postBack)}">
</form>
<script>document.getElementById("confirm").submit()</script>
</body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}


export const GET: APIRoute = ({ request }) => handleGET(request);
export const POST: APIRoute = ({ request }) => handlePOST(request);
