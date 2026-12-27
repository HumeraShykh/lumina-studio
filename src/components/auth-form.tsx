"use client";

import { useState } from "react";
import { refreshAccount } from "@/components/navbar";

export function AuthForm({
  mode,
  google,
  initialError = "",
}: {
  mode: "login" | "signup";
  google: boolean;
  initialError?: string;
}) {
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);

  async function onSubmit(formData: FormData) {
    setBusy(true);
    setError("");
    const payload = {
      name: String(formData.get("name") || ""),
      email: String(formData.get("email") || ""),
      password: String(formData.get("password") || ""),
    };
    const response = await fetch(mode === "signup" ? "/api/auth/signup" : "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(data.error || "Could not continue.");
      return;
    }
    refreshAccount();
    window.location.href = "/";
  }

  async function demo() {
    setBusy(true);
    const response = await fetch("/api/auth/demo", { method: "POST" });
    setBusy(false);
    if (!response.ok) {
      setError("Could not start a demo session.");
      return;
    }
    refreshAccount();
    window.location.href = "/";
  }

  return (
    <div className="glass mx-auto w-full max-w-md rounded-3xl p-6">
      <h1 className="font-display text-3xl">{mode === "signup" ? "Create your account" : "Welcome back"}</h1>
      <p className="mt-2 text-sm text-muted">
        {mode === "signup" ? "New accounts get 30 free credits." : "Log in to use your credits."}
      </p>
      <form action={onSubmit} className="mt-5 space-y-3">
        {mode === "signup" && (
          <input name="name" required placeholder="Name" className="w-full rounded-2xl border border-line bg-paper/60 px-4 py-2.5" />
        )}
        <input name="email" type="email" required placeholder="Email" className="w-full rounded-2xl border border-line bg-paper/60 px-4 py-2.5" />
        <input name="password" type="password" required minLength={8} placeholder="Password" className="w-full rounded-2xl border border-line bg-paper/60 px-4 py-2.5" />
        {error && <p className="text-sm text-red-300">{error}</p>}
        <button disabled={busy} className="w-full rounded-full bg-green py-2.5 font-medium text-paper disabled:opacity-50">
          {mode === "signup" ? "Sign up" : "Log in"}
        </button>
      </form>
      {google && (
        <a href="/api/auth/google" className="mt-3 block rounded-full border border-line py-2.5 text-center text-sm">
          Continue with Google
        </a>
      )}
      <button type="button" onClick={() => void demo()} className="mt-3 w-full rounded-full border border-line py-2.5 text-sm">
        Try the demo with 30 credits
      </button>
      <p className="mt-4 text-center text-sm text-muted">
        {mode === "signup" ? (
          <>
            Already have an account? <a href="/login" className="text-green">Log in</a>
          </>
        ) : (
          <>
            New here? <a href="/signup" className="text-green">Create an account</a>
          </>
        )}
      </p>
    </div>
  );
}
