"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import clsx from "clsx";
import {
  Activity,
  TrendingUp,
  Rocket,
  IndianRupee,
  MessageSquareText,
  LogOut,
  Menu,
  X,
  UserPlus,
  ChevronUp,
  ShieldCheck,
  ClipboardList,
  Settings,
  Presentation,
  Users,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { BLUEPRINT_ROLES, getRolePermissions, type BlueprintRole } from "@/lib/opsTypes";
import { Magnetic, PulseWaveform, useSlidingIndicator } from "./Tactile";

const NAV = [
  { href: "/onboarding", label: "Add Client", icon: UserPlus },
  { href: "/", label: "Client Health", icon: Activity },
  { href: "/operations", label: "Team Ops & Health", icon: Users },
  { href: "/reports", label: "Reports & PPTX", icon: Presentation },
  { href: "/scope", label: "Scope Master", icon: ClipboardList },
  { href: "/opportunities", label: "Upsell / Cross-Sell", icon: Rocket },
  { href: "/workload", label: "Workload / Profitability", icon: IndianRupee },
  { href: "/forecast", label: "Forecasting", icon: TrendingUp },
  { href: "/pulse", label: "Pulse Assistant", icon: MessageSquareText },
  { href: "/settings", label: "Settings", icon: Settings },
];

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AM";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function NavItems({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const activeHref =
    NAV.find((item) =>
      item.href === "/" ? pathname === "/" || pathname.startsWith("/clients") : pathname.startsWith(item.href)
    )?.href ?? "/";

  const { containerRef, setItemRef, rect } = useSlidingIndicator<HTMLDivElement>(activeHref);

  return (
    <nav ref={containerRef} className="relative space-y-1">
      {/* Shared sliding white pill indicator (layoutId spring equivalent) */}
      {rect.ready && (
        <div
          aria-hidden
          className="pointer-events-none absolute left-0 right-0 z-0 rounded-xl bg-white shadow-[0_2px_0_0_rgba(255,255,255,0.22)]"
          style={{
            height: `${rect.height}px`,
            transform: `translate3d(0, ${rect.top}px, 0)`,
            transition:
              "transform 420ms cubic-bezier(0.34, 1.56, 0.64, 1), height 300ms cubic-bezier(0.34, 1.56, 0.64, 1)",
          }}
        />
      )}

      {NAV.map((item) => {
        const active = item.href === activeHref;
        const Icon = item.icon;
        return (
          <div key={item.href} ref={setItemRef(item.href)}>
            <Link
              href={item.href}
              prefetch={true}
              onClick={onNavigate}
              className={clsx(
                "group nav-link",
                active ? "nav-link-active" : "hover:bg-white/[0.06]"
              )}
            >
              <Icon
                size={17}
                strokeWidth={active ? 2.3 : 1.9}
                className={clsx(
                  "shrink-0 transition-transform duration-300 ease-spring",
                  active
                    ? "text-ink"
                    : "text-neutral-400 group-hover:translate-x-0.5 group-hover:scale-110 group-hover:text-white"
                )}
              />
              <span className="truncate transition-transform duration-300 ease-spring group-hover:translate-x-0.5">
                {item.label}
              </span>
            </Link>
          </div>
        );
      })}
    </nav>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { user, loading, signOut, firebaseEnabled } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoHover, setLogoHover] = useState(false);
  const [sessionOpen, setSessionOpen] = useState(false);
  const [activeRole, setActiveRole] = useState<BlueprintRole>("Founder");
  const [switchingRole, setSwitchingRole] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/blueprint")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.ops?.activeRole) {
          setActiveRole(d.ops.activeRole as BlueprintRole);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pathname]);

  async function handleRoleChange(nextRole: BlueprintRole) {
    setActiveRole(nextRole);
    setSwitchingRole(true);
    try {
      await fetch("/api/blueprint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_role", role: nextRole }),
      });
      router.refresh();
    } finally {
      setSwitchingRole(false);
    }
  }

  const canViewRetainer = getRolePermissions(activeRole).canViewRetainer;

  const activeNav =
    NAV.find((item) =>
      item.href === "/" ? pathname === "/" || pathname.startsWith("/clients") : pathname.startsWith(item.href)
    ) ?? NAV[1];

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [mobileOpen]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper-soft">
        <div className="flex items-center gap-3 rounded-2xl border-[1.5px] border-ink bg-white px-5 py-3 shadow-tactile-sm">
          <PulseWaveform size={20} activeHover />
          <span className="font-mono text-xs font-semibold uppercase tracking-[0.14em]">Loading workspace</span>
        </div>
      </div>
    );
  }

  const SidebarInner = (
    <div className="flex h-full flex-col">
      {/* Brand header */}
      <div className="px-5 pb-4 pt-6">
        <Link
          href="/"
          onMouseEnter={() => setLogoHover(true)}
          onMouseLeave={() => setLogoHover(false)}
          className="group flex items-center gap-3 rounded-xl p-1 transition-transform duration-300 ease-spring active:scale-[0.98]"
        >
          <Magnetic strength={0.28} maxOffset={5}>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-white text-ink transition-all duration-300 ease-spring group-hover:-translate-y-0.5 group-hover:rotate-[-3deg] group-hover:shadow-[3px_3px_0px_#404040]">
              <PulseWaveform size={19} activeHover={logoHover} />
            </div>
          </Magnetic>
          <div>
            <div className="font-display text-[15px] font-bold tracking-[-0.03em] text-white">Account Pulse</div>
          </div>
        </Link>
      </div>

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-2">
        <div className="mb-2 px-3 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-600">
          Workspace
        </div>
        <NavItems onNavigate={() => setMobileOpen(false)} />
      </div>

      {/* Interactive compact role & profile card */}
      <div className="border-t border-white/10 p-3 space-y-2">
        <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-neutral-400">
              Role view
            </span>
            <span
              className={clsx(
                "rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold",
                canViewRetainer
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "bg-amber-500/20 text-amber-300"
              )}
            >
              {canViewRetainer ? "Retainer visible" : "Retainer hidden"}
            </span>
          </div>
          <select
            aria-label="Active workspace role"
            value={activeRole}
            disabled={switchingRole}
            onChange={(e) => handleRoleChange(e.target.value as BlueprintRole)}
            className="mt-1.5 w-full rounded-lg border border-white/15 bg-neutral-900 px-2 py-1 font-mono text-[11px] font-semibold text-white outline-none focus:border-white/40"
          >
            {BLUEPRINT_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <div className="rounded-xl border border-white/10 bg-white/[0.04] transition-colors hover:border-white/20">
          <button
            type="button"
            onClick={() => setSessionOpen((o) => !o)}
            aria-expanded={sessionOpen}
            className="flex w-full items-center justify-between gap-2.5 px-3 py-2.5 text-left"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white font-mono text-xs font-bold text-ink">
                {getInitials(user.name)}
                {/* Live pulsing status dot */}
                <span className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-60" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full border-2 border-ink bg-white" />
                </span>
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-white">{user.name}</div>
                <div className="truncate font-mono text-[10px] uppercase tracking-[0.08em] text-neutral-400">
                  {user.mode === "demo" ? "Active · Live" : "Signed in"}
                </div>
              </div>
            </div>
            <ChevronUp
              size={15}
              className={clsx(
                "shrink-0 text-neutral-400 transition-transform duration-300 ease-spring",
                !sessionOpen && "rotate-180"
              )}
            />
          </button>

          {/* Expandable session details */}
          <div
            className={clsx(
              "grid transition-all duration-300 ease-spring",
              sessionOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
            )}
          >
            <div className="overflow-hidden">
              <div className="space-y-2.5 border-t border-white/10 px-3 py-2.5">
                <div className="flex items-start gap-2 text-[11px] text-neutral-400">
                  <ShieldCheck size={14} className="mt-0.5 shrink-0 text-neutral-300" />
                  <div className="min-w-0">
                    <div className="truncate font-mono text-[11px] text-neutral-200">
                      {user.mode === "demo" ? "Workspace session" : user.email}
                    </div>
                    <div className="mt-0.5 text-[10px] leading-snug text-neutral-500">
                      {firebaseEnabled ? "Firebase auth active" : "O Positive Account Pulse"}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => signOut()}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-neutral-200 transition-all duration-200 ease-spring hover:border-white hover:bg-white hover:text-ink"
                >
                  <LogOut size={13} /> Sign out
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[264px_1fr]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen border-r border-ink bg-ink lg:block">{SidebarInner}</aside>

      {/* Mobile sticky top bar */}
      <div className="sticky top-0 z-40 flex items-center justify-between border-b border-ink bg-ink/95 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-sm lg:hidden">
        <Link href="/" className="flex min-w-0 items-center gap-2.5 text-white">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-ink">
            <PulseWaveform size={15} />
          </span>
          <div className="min-w-0">
            <div className="truncate font-display text-sm font-bold tracking-[-0.02em]">Account Pulse</div>
            <div className="truncate font-mono text-[10px] uppercase tracking-[0.12em] text-neutral-400">
              {activeNav.label}
            </div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open menu"
          aria-expanded={mobileOpen}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 text-white transition-colors hover:bg-white/10 active:scale-95"
        >
          <Menu size={20} />
        </button>
      </div>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Workspace navigation">
          <div className="absolute inset-0 bg-black/55 backdrop-blur-[1px]" onClick={() => setMobileOpen(false)} />
          <aside className="animate-fade-in absolute left-0 top-0 h-full w-[min(18.5rem,86vw)] bg-ink pb-[env(safe-area-inset-bottom)] shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close menu"
              className="absolute right-3 top-5 z-10 flex h-9 w-9 items-center justify-center rounded-lg text-neutral-400 hover:bg-white/10 hover:text-white"
            >
              <X size={20} />
            </button>
            {SidebarInner}
          </aside>
        </div>
      )}

      <main className="min-w-0 bg-paper-soft">
        <div className="mx-auto max-w-[1180px] px-3.5 py-5 pb-10 sm:px-5 sm:py-7 lg:px-10 lg:py-9">{children}</div>
      </main>
    </div>
  );
}
