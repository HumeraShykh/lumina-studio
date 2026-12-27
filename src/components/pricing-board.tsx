"use client";

import { useState } from "react";
import { refreshAccount } from "@/components/navbar";
import { PACKAGES } from "@/lib/config";

const paid = [PACKAGES.starter, PACKAGES.pro, PACKAGES.agency] as const;

export function PricingBoard() {
  const [currency, setCurrency] = useState<"PKR" | "USD">("PKR");
  const [open, setOpen] = useState<(typeof paid)[number] | null>(null);
  const [provider, setProvider] = useState<"jazzcash" | "easypaisa">("jazzcash");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [paidDone, setPaidDone] = useState(false);
  const [walletPaymentId, setWalletPaymentId] = useState("");
  const [mobile, setMobile] = useState("");
  const [cnic, setCnic] = useState("");

  async function payWallet() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/payments/jazzcash", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId: walletPaymentId, mobile, cnic }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "JazzCash payment failed.");
      refreshAccount();
      setPaidDone(true);
      setMessage(`Payment complete. ${data.credits} credits are now on your account.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "JazzCash payment failed.");
    } finally {
      setBusy(false);
    }
  }

  async function checkout() {
    if (!open) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/payments/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packageId: open.id, provider, currency }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Checkout failed.");
      if (data.mode === "wallet") {
        setWalletPaymentId(data.paymentId);
        setMessage("Enter the JazzCash mobile number and the last 6 digits of the CNIC.");
        return;
      }
      if (data.mode === "demo") {
        const paidResponse = await fetch("/api/payments/demo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paymentId: data.paymentId }),
        });
        const paidData = await paidResponse.json();
        if (!paidResponse.ok) throw new Error(paidData.error || "Test payment failed.");
        refreshAccount();
        setPaidDone(true);
        setMessage(`Test payment complete. ${paidData.credits} credits are now on your account.`);
        return;
      }
      const form = document.createElement("form");
      form.method = "POST";
      form.action = data.action;
      for (const [key, value] of Object.entries(data.fields as Record<string, string>)) {
        const input = document.createElement("input");
        input.type = "hidden";
        input.name = key;
        input.value = value;
        form.appendChild(input);
      }
      document.body.appendChild(form);
      form.submit();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Checkout failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="mb-6 flex justify-center">
        <div className="rounded-full border border-line bg-card p-1 text-sm">
          <button
            type="button"
            onClick={() => setCurrency("PKR")}
            className={`rounded-full px-4 py-1.5 ${currency === "PKR" ? "bg-ink text-paper" : ""}`}
          >
            PKR
          </button>
          <button
            type="button"
            onClick={() => setCurrency("USD")}
            className={`rounded-full px-4 py-1.5 ${currency === "USD" ? "bg-ink text-paper" : ""}`}
          >
            USD
          </button>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-4">
        <article className="glass rounded-3xl p-5">
          <h2 className="font-display text-2xl">Free</h2>
          <p className="mt-2 text-3xl font-medium">0</p>
          <p className="mt-2 text-sm text-muted">{PACKAGES.free.blurb}</p>
          <p className="mt-4 text-sm">30 credits, one time</p>
        </article>
        {paid.map((pack) => (
          <article
            key={pack.id}
            className={`rounded-3xl border p-5 ${"popular" in pack && pack.popular ? "border-green bg-green text-paper" : "glass"}`}
          >
            {"popular" in pack && pack.popular && (
              <p className="text-xs font-medium">Most popular</p>
            )}
            <h2 className="font-display text-2xl">{pack.name}</h2>
            <p className="mt-2 text-3xl font-medium">
              {currency === "PKR" ? `Rs ${pack.pkr.toLocaleString("en-PK")}` : `$${pack.usd}`}
            </p>
            <p className={`mt-2 text-sm ${"popular" in pack && pack.popular ? "text-paper/80" : "text-muted"}`}>
              {pack.blurb}
            </p>
            <button
              type="button"
              onClick={() => {
                setOpen(pack);
                setMessage("");
                setPaidDone(false);
                setWalletPaymentId("");
                setMobile("");
                setCnic("");
              }}
              className={`mt-5 rounded-full px-4 py-2 text-sm font-medium ${
                "popular" in pack && pack.popular ? "bg-paper text-green-dark" : "bg-ink text-paper"
              }`}
            >
              Buy credits
            </button>
          </article>
        ))}
      </div>

      {open && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-ink/40 p-4">
          <div className="glass w-full max-w-md rounded-3xl p-5">
            <h3 className="font-display text-2xl">Checkout · {open.name}</h3>
            <p className="mt-2 text-sm text-muted">
              {open.credits} credits. JazzCash and EasyPaisa charge in PKR
              {currency === "USD" ? ` (shown as $${open.usd})` : ""}.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setProvider("jazzcash")}
                className={`rounded-2xl border px-3 py-3 text-sm ${provider === "jazzcash" ? "border-green bg-green/10" : "border-line"}`}
              >
                JazzCash
              </button>
              <button
                type="button"
                onClick={() => setProvider("easypaisa")}
                className={`rounded-2xl border px-3 py-3 text-sm ${provider === "easypaisa" ? "border-green bg-green/10" : "border-line"}`}
              >
                EasyPaisa
              </button>
            </div>
            <p className="mt-3 text-sm">
              Amount: Rs {open.pkr.toLocaleString("en-PK")}
            </p>
            {walletPaymentId && provider === "jazzcash" && (
              <div className="mt-3 space-y-2">
                <input
                  value={mobile}
                  onChange={(event) => setMobile(event.target.value)}
                  placeholder="JazzCash mobile 03XXXXXXXXX"
                  className="w-full rounded-2xl border border-line bg-paper px-3 py-2 text-sm"
                />
                <input
                  value={cnic}
                  onChange={(event) => setCnic(event.target.value)}
                  placeholder="Last 6 digits of CNIC"
                  className="w-full rounded-2xl border border-line bg-paper px-3 py-2 text-sm"
                />
              </div>
            )}
            {message && <p className="mt-3 text-sm">{message}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(null)} className="rounded-full px-4 py-2 text-sm">
                Close
              </button>
              <button
                type="button"
                disabled={busy || paidDone}
                onClick={() => void (walletPaymentId ? payWallet() : checkout())}
                className="rounded-full bg-green px-4 py-2 text-sm font-medium text-paper disabled:opacity-50"
              >
                {busy ? "Processing…" : `Pay with ${provider === "jazzcash" ? "JazzCash" : "EasyPaisa"}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
