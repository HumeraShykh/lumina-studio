"use client";

import { useEffect, useState } from "react";

type Me = {
  user: { name: string; email: string; credits: number; plan: string } | null;
};

export function Navbar() {
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    const load = () => {
      fetch("/api/me")
        .then((response) => response.json())
        .then((data: Me) => setMe(data))
        .catch(() => setMe({ user: null }));
    };
    load();
    window.addEventListener("lumina:refresh", load);
    return () => window.removeEventListener("lumina:refresh", load);
  }, []);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.dispatchEvent(new Event("lumina:refresh"));
  }

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4">
        <a href="/" className="flex shrink-0 items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-full bg-[linear-gradient(135deg,#6d28d9,#db2777)] text-sm font-semibold text-white">
            L
          </span>
          <span className="hidden font-display text-xl tracking-tight sm:inline">Lumina Studio</span>
        </a>
        <nav className="flex items-center gap-2 text-sm sm:gap-3">
          <a href="/pricing" className="whitespace-nowrap rounded-full px-2 py-1.5 text-muted hover:text-ink sm:px-3">
            Pricing
          </a>
          {me?.user ? (
            <>
              <a
                href="/account"
                className="credits-badge tabular whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium"
              >
                {me.user.credits} credits
              </a>
              <a href="/account" className="hidden whitespace-nowrap text-muted hover:text-ink sm:inline">
                Account
              </a>
              <button type="button" onClick={logout} className="whitespace-nowrap text-muted hover:text-ink">
                Log out
              </button>
            </>
          ) : (
            <a href="/login" className="btn btn-primary whitespace-nowrap px-3.5 py-1.5 text-sm">
              Log in
            </a>
          )}
        </nav>
      </div>
    </header>
  );
}

export function refreshAccount() {
  window.dispatchEvent(new Event("lumina:refresh"));
}
