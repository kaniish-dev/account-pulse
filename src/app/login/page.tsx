"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Magnetic, PulseWaveform } from "@/components/Tactile";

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
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-ink shadow-[3px_3px_0px_#404040]">
            <PulseWaveform size={20} />
          </div>
          <div>
            <div className="font-display text-base font-bold tracking-[-0.02em]">Account Pulse</div>
          </div>
        </div>
        <div>
          <div className="mb-3 font-mono text-[11px] uppercase tracking-[0.16em] text-white/50">
            Client Intelligence Engine
          </div>
          <h1 className="max-w-md text-4xl font-extrabold leading-[1.1] tracking-[-0.035em]">
            Rescue, retain or expand — one clear action per client.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-white/65">
            Account Pulse unifies client health, SEO &amp; GEO performance, monthly deliverables,
            and account profitability in one workspace.
          </p>
        </div>
        <div className="font-mono text-[11px] text-white/40">O Positive · Client Intelligence Workspace</div>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center bg-paper-soft p-4 sm:p-6">
        <div className="w-full max-w-sm rounded-2xl border border-[#E2E2E2] bg-white p-5 shadow-tactile-sm sm:p-7">
          <div className="mb-6 lg:hidden">
            <div className="flex items-center gap-2.5 text-ink">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink text-white">
                <PulseWaveform size={16} />
              </span>
              <span className="font-display font-bold tracking-[-0.02em]">Account Pulse</span>
            </div>
          </div>
          <div className="kicker">{mode === "in" ? "Workspace Access" : "New Account"}</div>
          <h2 className="mt-1.5 text-2xl font-extrabold tracking-[-0.03em]">
            {mode === "in" ? "Sign in" : "Create account"}
          </h2>
          <p className="mt-1 text-sm text-ink-faint">
            {firebaseEnabled ? "Use your O Positive account." : "Sign in with your O Positive email or open the workspace."}
          </p>

          <form onSubmit={submit} className="mt-6 space-y-3.5">
            <div>
              <label className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@opositive.io"
                className="inp"
              />
            </div>
            <div>
              <label className="mb-1.5 block font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="inp"
              />
            </div>
            {error && <div className="rounded-xl border border-ink bg-paper-muted px-3 py-2 text-xs font-medium text-ink">{error}</div>}
            <Magnetic className="w-full" strength={0.14} maxOffset={4}>
              <button type="submit" disabled={busy} className="group btn-primary w-full disabled:opacity-50">
                <span>{mode === "in" ? "Sign in" : "Create account"}</span>
                <ArrowRight size={16} className="arrow-bounce" />
              </button>
            </Magnetic>
          </form>

          <div className="my-5 flex items-center gap-3 font-mono text-[11px] uppercase text-ink-faint">
            <div className="h-px flex-1 bg-paper-line" /> or <div className="h-px flex-1 bg-paper-line" />
          </div>

          <div className="space-y-2.5">
            <button onClick={google} disabled={busy} className="btn-ghost w-full">
              Continue with Google
            </button>
            {!firebaseEnabled && (
              <button onClick={demo} disabled={busy} className="group btn-ghost w-full">
                <span>Enter workspace</span>
                <ArrowRight size={15} className="arrow-bounce" />
              </button>
            )}
          </div>

          <button
            onClick={() => setMode(mode === "in" ? "up" : "in")}
            className="mt-6 w-full text-center font-mono text-xs text-ink-faint underline-offset-4 hover:text-ink hover:underline"
          >
            {mode === "in" ? "No account? Create one" : "Already have an account? Sign in"}
          </button>
        </div>
      </div>
    </div>
  );
}
