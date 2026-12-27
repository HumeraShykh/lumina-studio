import { createCipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { PACKAGES, env, hasEasyPaisa, hasJazzCash, type PackageId } from "../config";
import { sql, sqlOne } from "../db";
import { addCredits } from "../credits";
import { newId } from "../ids";

export type Provider = "jazzcash" | "easypaisa";
export type Currency = "PKR" | "USD";

export function packagePrice(packageId: PackageId, currency: Currency): number {
  const pack = PACKAGES[packageId];
  return currency === "PKR" ? pack.pkr : pack.usd;
}

export async function createPayment(input: {
  userId: string;
  packageId: Exclude<PackageId, "free">;
  provider: Provider;
  currency: Currency;
}) {
  const pack = PACKAGES[input.packageId];
  const amount = packagePrice(input.packageId, input.currency);
  const id = newId("pay_");
  await sql(
    `insert into payments (id, user_id, package_id, provider, currency, amount, credits, status)
     values ($1, $2, $3, $4, $5, $6, $7, 'pending')`,
    [id, input.userId, input.packageId, input.provider, input.currency, amount, pack.credits],
  );
  return { id, amount, credits: pack.credits, name: pack.name };
}

export async function markPaid(paymentId: string, providerRef: string): Promise<boolean> {
  const payment = await sqlOne<{
    id: string;
    user_id: string;
    credits: number;
    package_id: string;
    status: string;
  }>("select id, user_id, credits, package_id, status from payments where id = $1", [paymentId]);
  if (!payment) return false;
  if (payment.status === "paid") return true;
  const updated = await sqlOne<{ id: string }>(
    "update payments set status = 'paid', provider_ref = $2, paid_at = now() where id = $1 and status = 'pending' returning id",
    [paymentId, providerRef],
  );
  if (!updated) return payment.status === "paid";
  await addCredits(payment.user_id, Number(payment.credits), payment.package_id);
  return true;
}

export function jazzTxnRef(paymentId: string): string {
  return `T${paymentId.replace(/[^a-zA-Z0-9]/g, "").slice(-19)}`.slice(0, 20);
}

export async function chargeJazzCashWallet(input: {
  paymentId: string;
  amountPkr: number;
  mobile: string;
  cnic: string;
}): Promise<{ ok: true; ref: string } | { ok: false; error: string }> {
  if (!hasJazzCash()) return { ok: false, error: "JazzCash is not configured." };
  if (!/^03\d{9}$/.test(input.mobile)) return { ok: false, error: "Enter a JazzCash mobile number like 03XXXXXXXXX." };
  if (!/^\d{6}$/.test(input.cnic)) return { ok: false, error: "Enter the last 6 digits of the CNIC." };

  const stamp = formatJazzDate(new Date());
  const expiry = formatJazzDate(new Date(Date.now() + 60 * 60 * 1000));
  const txnRef = jazzTxnRef(input.paymentId);
  const fields: Record<string, string> = {
    pp_Language: "EN",
    pp_MerchantID: env("JAZZCASH_MERCHANT_ID"),
    pp_SubMerchantID: "",
    pp_Password: env("JAZZCASH_PASSWORD"),
    pp_TxnRefNo: txnRef,
    pp_MobileNumber: input.mobile,
    pp_CNIC: input.cnic,
    pp_Amount: String(Math.round(input.amountPkr * 100)),
    pp_DiscountedAmount: "",
    pp_TxnCurrency: "PKR",
    pp_TxnDateTime: stamp,
    pp_BillReference: txnRef,
    pp_Description: "Lumina Studio credits",
    pp_TxnExpiryDateTime: expiry,
    pp_Version: "1.1",
    pp_TxnType: "MPAY",
    ppmpf_1: input.paymentId,
  };
  fields.pp_SecureHash = jazzHash(fields);
  await sql("update payments set txn_ref = $2, txn_at = $3 where id = $1 and status = 'pending'", [
    input.paymentId,
    txnRef,
    stamp,
  ]);

  const sandbox = env("JAZZCASH_SANDBOX") !== "false";
  const endpoint = sandbox
    ? "https://sandbox.jazzcash.com.pk/ApplicationAPI/API/2.0/Purchase/DoMWalletTransaction"
    : "https://payments.jazzcash.com.pk/ApplicationAPI/API/2.0/Purchase/DoMWalletTransaction";
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(fields),
  });
  if (!response.ok) return { ok: false, error: "JazzCash could not start this payment." };
  const result = stringFields((await response.json()) as Record<string, unknown>);
  if (!verifyJazzCash(result)) {
    return { ok: false, error: "JazzCash returned an unverified response." };
  }
  if (result.pp_ResponseCode !== "000") {
    return { ok: false, error: result.pp_ResponseMessage || "JazzCash did not approve this payment." };
  }
  const paidAmount = Number(result.pp_Amount || fields.pp_Amount);
  if (paidAmount !== Number(fields.pp_Amount)) {
    return { ok: false, error: "JazzCash returned a different amount." };
  }
  return { ok: true, ref: result.pp_RetreivalReferenceNo || result.pp_RetrievalReferenceNo || txnRef };
}

export async function inquireJazzCash(txnRef: string): Promise<boolean> {
  if (!hasJazzCash() || !txnRef) return false;
  const fields: Record<string, string> = {
    pp_TxnRefNo: txnRef,
    pp_MerchantID: env("JAZZCASH_MERCHANT_ID"),
    pp_Password: env("JAZZCASH_PASSWORD"),
    pp_Version: "1.1",
  };
  fields.pp_SecureHash = jazzHash(fields);
  const sandbox = env("JAZZCASH_SANDBOX") !== "false";
  const endpoint = sandbox
    ? "https://sandbox.jazzcash.com.pk/ApplicationAPI/API/PaymentInquiry/Inquire"
    : "https://payments.jazzcash.com.pk/ApplicationAPI/API/PaymentInquiry/Inquire";
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(fields),
  });
  if (!response.ok) return false;
  const result = stringFields((await response.json()) as Record<string, unknown>);
  if (!verifyJazzCash(result)) return false;
  return result.pp_ResponseCode === "000" || result.responseCode === "000";
}

function stringFields(input: Record<string, unknown>): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const [key, value] of Object.entries(input)) fields[key] = String(value ?? "");
  return fields;
}

export function verifyJazzCash(fields: Record<string, string>): boolean {
  const received = (fields.pp_SecureHash ?? "").toUpperCase();
  const copy = { ...fields };
  delete copy.pp_SecureHash;
  const expected = jazzHash(copy);
  const left = Buffer.from(received);
  const right = Buffer.from(expected);
  return left.length > 0 && left.length === right.length && timingSafeEqual(left, right);
}

export function verifyEasyPaisaCallback(fields: Record<string, string>): boolean {
  if (!hasEasyPaisa()) return false;
  const received = fields.merchantHashedReq || fields.merchantHashedResp || "";
  if (!received) return false;
  const copy = { ...fields };
  delete copy.merchantHashedReq;
  delete copy.merchantHashedResp;
  const payload = Object.keys(copy)
    .filter((key) => copy[key] !== "")
    .sort()
    .map((key) => `${key}=${copy[key]}`)
    .join("&");
  const expected = easyPaisaHash(payload, env("EASYPAISA_HASH_KEY"));
  const left = Buffer.from(received);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

function jazzHash(fields: Record<string, string>): string {
  const salt = env("JAZZCASH_INTEGRITY_SALT");
  const values = Object.keys(fields)
    .filter((key) => key.startsWith("pp") && fields[key] !== "")
    .sort()
    .map((key) => fields[key]);
  const payload = `${salt}&${values.join("&")}`;
  return createHmac("sha256", salt).update(payload).digest("hex").toUpperCase();
}

function formatJazzDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

export function easyPaisaCheckout(input: {
  paymentId: string;
  amount: number;
  returnUrl: string;
}) {
  if (!hasEasyPaisa()) return null;
  const expiry = new Date(Date.now() + 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  const expiryDate = `${expiry.getFullYear()}${pad(expiry.getMonth() + 1)}${pad(expiry.getDate())} ${pad(expiry.getHours())}${pad(expiry.getMinutes())}${pad(expiry.getSeconds())}`;
  const query = `amount=${input.amount.toFixed(1)}&orderRefNum=${input.paymentId}&paymentMethod=InitialRequest&postBackURL=${input.returnUrl}&storeId=${env("EASYPAISA_STORE_ID")}&timeStamp=${expiryDate}`;
  const hash = easyPaisaHash(query, env("EASYPAISA_HASH_KEY"));
  const sandbox = env("EASYPAISA_SANDBOX") !== "false";
  const action = sandbox
    ? "https://easypaystg.easypaisa.com.pk/easypay/Index.jsf"
    : "https://easypay.easypaisa.com.pk/easypay/Index.jsf";
  return {
    action,
    fields: {
      storeId: env("EASYPAISA_STORE_ID"),
      amount: input.amount.toFixed(1),
      postBackURL: input.returnUrl,
      orderRefNum: input.paymentId,
      expiryDate,
      merchantHashedReq: hash,
      autoRedirect: "1",
      paymentMethod: "InitialRequest",
    },
  };
}

function easyPaisaHash(payload: string, key: string): string {
  const cipher = createCipheriv("aes-128-ecb", Buffer.from(key.slice(0, 16).padEnd(16, "0")), null);
  return Buffer.concat([cipher.update(payload, "utf8"), cipher.final()]).toString("base64");
}

export function randomRef() {
  return randomBytes(6).toString("hex");
}
