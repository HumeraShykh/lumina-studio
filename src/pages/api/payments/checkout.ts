import type { APIRoute } from "astro";
import { PACKAGES, appOrigin, hasEasyPaisa, hasJazzCash, paymentsLive, type PackageId } from "@/lib/config";
import { assertSameOriginMutation, jsonError } from "@/lib/http";
import { createPayment, easyPaisaCheckout, type Currency, type Provider } from "@/lib/payments";
import { getRequestUser } from "@/lib/session";

async function handlePOST(request: Request) {
  const blocked = assertSameOriginMutation(request);
  if (blocked) return blocked;
  const user = await getRequestUser(request);
  if (!user) return jsonError("Sign in to buy credits.", 401);
  const body = (await request.json().catch(() => null)) as {
    packageId?: string;
    provider?: string;
    currency?: string;
  } | null;
  const packageId = body?.packageId as PackageId;
  if (!packageId || packageId === "free" || !(packageId in PACKAGES)) {
    return jsonError("Choose a paid package.", 400);
  }
  const provider: Provider = body?.provider === "easypaisa" ? "easypaisa" : "jazzcash";
  const currency: Currency = body?.currency === "USD" ? "USD" : "PKR";
  const payment = await createPayment({
    userId: user.id,
    packageId,
    provider,
    currency: "PKR",
  });
  const returnUrl = `${appOrigin(request)}/api/payments/return`;
  if (!paymentsLive()) {
    return Response.json({
      mode: "demo",
      paymentId: payment.id,
      amount: PACKAGES[packageId].pkr,
      currency: "PKR",
      credits: payment.credits,
      provider,
      displayCurrency: currency,
    });
  }
  if (provider === "jazzcash" && hasJazzCash()) {
    return Response.json({
      mode: "wallet",
      paymentId: payment.id,
      amount: payment.amount,
      currency: "PKR",
      credits: payment.credits,
      provider,
    });
  }
  if (provider === "easypaisa" && hasEasyPaisa()) {
    const checkout = easyPaisaCheckout({
      paymentId: payment.id,
      amount: payment.amount,
      returnUrl,
    });
    if (!checkout) return jsonError("EasyPaisa checkout is unavailable.", 503);
    return Response.json({ mode: "redirect", paymentId: payment.id, ...checkout });
  }
  return Response.json({
    mode: "demo",
    paymentId: payment.id,
    amount: payment.amount,
    currency: "PKR",
    credits: payment.credits,
    provider,
  });
}

export const POST: APIRoute = ({ request }) => handlePOST(request);
