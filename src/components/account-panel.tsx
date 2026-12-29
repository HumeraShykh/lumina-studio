"use client";

import { useEffect, useState } from "react";

type Me = {
  user: { name: string; email: string; credits: number; plan: string } | null;
  usage: { id: string; tool: string; credits: number; status: string; created_at: string }[];
  payments: {
    id: string;
    package_id: string;
    provider: string;
    currency: string;
    amount: number;
    credits: number;
    status: string;
    created_at: string;
  }[];
};

export function AccountPanel() {
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    fetch("/api/me")
      .then((response) => response.json())
      .then((data: Me) => setMe(data));
  }, []);

  if (!me) return <p className="text-muted">Loading account…</p>;
  if (!me.user) {
    return (
      <p>
        <a href="/login" className="font-medium text-green">
          Log in
        </a>{" "}
        to see credits and payments.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <section className="glass rounded-3xl p-5">
        <p className="text-sm text-muted">{me.user.email}</p>
        <h1 className="font-display text-3xl">{me.user.name}</h1>
        <p className="mt-3 text-lg">
          <span className="tabular">{me.user.credits}</span> credits · {me.user.plan} plan
        </p>
        <a href="/pricing" className="btn btn-primary mt-4 inline-flex px-4 py-2 text-sm">
          Buy credits
        </a>
      </section>
      <section className="glass rounded-3xl p-5">
        <h2 className="font-display text-2xl">Usage</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {me.usage.length === 0 && <li className="text-muted">No tool runs yet.</li>}
          {me.usage.map((row) => (
            <li key={row.id} className="flex justify-between gap-3 border-b border-line/70 py-2">
              <span>
                {row.tool} · {row.status}
              </span>
              <span className="tabular">
                {row.credits} {Number(row.credits) === 1 ? "credit" : "credits"}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className="glass rounded-3xl p-5">
        <h2 className="font-display text-2xl">Payments</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {me.payments.length === 0 && <li className="text-muted">No payments yet.</li>}
          {me.payments.map((row) => (
            <li key={row.id} className="flex justify-between gap-3 border-b border-line/70 py-2">
              <span>
                {row.package_id} · {row.provider} · {row.status}
              </span>
              <span className="tabular">
                {row.currency} {row.amount}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
