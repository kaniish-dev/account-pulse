"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Activity, ArrowRight } from "lucide-react";
import { useAuth } from "@/lib/auth";

export default function LoginPage() {
  const { user, loading, firebaseEnabled, signInEmail, signUpEmail, signInGoogle, signInDemo } = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!loading && user) router.replace("/");
  }, [loading, user, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (mode === "in") await signInEmail(email, password);
      else await signUpEmail(email, password);
      router.replace("/");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setBusy(true);
    setError("");
    try {
      await signInGoogle();
      router.replace("/");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not sign in with Google.");
    } finally {
      setBusy(false);
    }
  }

  async function demo() {
    setBusy(true);
    await signInDemo();
    router.replace("/");
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Brand panel */}
      <div className="relative hidden flex-col justify-between bg-ink p-12 text-white lg:flex">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-ink">
            <Activity size={20} strokeWidth={2.4} />
          </div>
          <span className="text-base font-semibold">Account Pulse</span>
        </div>
        <div>
          <h1 className="max-w-md text-3xl font-semibold leading-tight tracking-tight">
            Rescue, retain or expand — one clear action per client.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-white/60">
            Account Pulse reads every client&apos;s results, relationship and workload, then tells the
            account manager what to do next and drafts it. The maths is done by rules; the AI only
            handles the judgment.
          </p>
        </div>
        <div className="text-[11px] text-white/40">Prototype · all clients and figures are fictional sample data.</div>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center bg-paper-soft p-6">
        <div className="w-full max-w-sm">
          <div className="mb-6 lg:hidden">
            <div className="flex items-center gap-2 text-ink">
              <Activity size={20} />
              <span className="font-semibold">Account Pulse</span>
            </div>
          </div>
          <h2 className="text-xl font-semibold tracking-tight">
            {mode === "in" ? "Sign in" : "Create account"}
          </h2>
          <p className="mt-1 text-sm text-ink-faint">
            {firebaseEnabled ? "Use your O Positive account." : "Dev mode — any email works, or jump straight into the demo."}
          </p>

          <form onSubmit={submit} className="mt-6 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-muted">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@opositive.io"
                className="w-full rounded-lg border border-paper-line bg-white px-3 py-2 text-sm outline-none focus:border-ink"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-muted">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-paper-line bg-white px-3 py-2 text-sm outline-none focus:border-ink"
              />
            </div>
            {error && <div className="rounded-lg bg-paper-muted px-3 py-2 text-xs text-ink">{error}</div>}
            <button type="submit" disabled={busy} className="btn-primary w-full disabled:opacity-50">
              {mode === "in" ? "Sign in" : "Create account"} <ArrowRight size={16} />
            </button>
          </form>

          <div className="my-4 flex items-center gap-3 text-xs text-ink-faint">
            <div className="h-px flex-1 bg-paper-line" /> or <div className="h-px flex-1 bg-paper-line" />
          </div>

          <div className="space-y-2">
            <button onClick={google} disabled={busy} className="btn-ghost w-full">
              Continue with Google
            </button>
            {!firebaseEnabled && (
              <button onClick={demo} disabled={busy} className="btn-ghost w-full">
                Enter the demo →
              </button>
            )}
          </div>

          <button
            onClick={() => setMode(mode === "in" ? "up" : "in")}
            className="mt-6 w-full text-center text-xs text-ink-faint hover:text-ink"
          >
            {mode === "in" ? "No account? Create one" : "Already have an account? Sign in"}
          </button>
        </div>
      </div>
    </div>
  );
}
