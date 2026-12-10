"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import clsx from "clsx";
import {
  HeartPulse,
  TrendingUp,
  Target,
  Scale,
  BookOpen,
  LogOut,
  Activity,
  Menu,
  X,
  UserPlus,
} from "lucide-react";
import { useAuth } from "@/lib/auth";

const NAV = [
  { href: "/onboarding", label: "Add Client", icon: UserPlus },
  { href: "/", label: "Client Health", icon: HeartPulse },
  { href: "/opportunities", label: "Upsell / Cross-Sell", icon: Target },
  { href: "/workload", label: "Workload / Profitability", icon: Scale },
  { href: "/forecast", label: "Forecasting", icon: TrendingUp },
  { href: "/method", label: "Method", icon: BookOpen },
];

function NavItems({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="space-y-1">
      {NAV.map((item) => {
        const active = item.href === "/" ? pathname === "/" || pathname.startsWith("/clients") : pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={clsx("nav-link", active && "nav-link-active")}
          >
            <Icon size={17} strokeWidth={2} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { user, loading, signOut, firebaseEnabled } = useAuth();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Activity className="animate-pulse" size={22} />
      </div>
    );
  }

  const SidebarInner = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-ink">
          <Activity size={18} strokeWidth={2.4} />
        </div>
        <div>
          <div className="text-sm font-semibold leading-tight text-white">Account Pulse</div>
        </div>
      </div>
      <div className="flex-1 px-3 py-2">
        <NavItems onNavigate={() => setMobileOpen(false)} />
      </div>
      <div className="border-t border-white/10 px-3 py-3">
        <div className="flex items-center justify-between gap-2 px-2 py-1.5">
          <div className="min-w-0">
            <div className="truncate text-sm font-medium text-white">{user.name}</div>
            <div className="truncate text-[11px] text-neutral-500">
              {user.mode === "demo" ? "Demo session" : user.email}
            </div>
          </div>
          <button onClick={() => signOut()} className="rounded-md p-1.5 text-neutral-400 hover:bg-white/10 hover:text-white" title="Sign out">
            <LogOut size={16} />
          </button>
        </div>
        {!firebaseEnabled && (
          <div className="mt-2 rounded-md bg-white/5 px-2 py-1.5 text-[10px] leading-snug text-neutral-500">
            Dev auth · add Firebase keys for live login
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[256px_1fr]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen bg-ink lg:block">{SidebarInner}</aside>

      {/* Mobile top bar */}
      <div className="flex items-center justify-between bg-ink px-4 py-3 lg:hidden">
        <div className="flex items-center gap-2 text-white">
          <Activity size={18} />
          <span className="text-sm font-semibold">Account Pulse</span>
        </div>
        <button onClick={() => setMobileOpen(true)} className="text-white"><Menu size={22} /></button>
      </div>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <aside className="absolute left-0 top-0 h-full w-72 bg-ink">
            <button onClick={() => setMobileOpen(false)} className="absolute right-3 top-4 text-neutral-400"><X size={20} /></button>
            {SidebarInner}
          </aside>
        </div>
      )}

      <main className="min-w-0">
        <div className="mx-auto max-w-[1180px] px-5 py-7 lg:px-8 lg:py-9">{children}</div>
      </main>
    </div>
  );
}
