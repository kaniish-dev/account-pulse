"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import clsx from "clsx";
import { Check, ChevronDown, Minus, Plus } from "lucide-react";

/**
 * Subtle magnetic cursor-follow wrapper with spring snap-back.
 * Uses GPU translate3d and skips motion when prefers-reduced-motion is set.
 */
export function Magnetic({
  children,
  strength = 0.22,
  maxOffset = 6,
  className,
}: {
  children: ReactNode;
  strength?: number;
  maxOffset?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [hovering, setHovering] = useState(false);

  const onMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const dx = (e.clientX - (rect.left + rect.width / 2)) * strength;
      const dy = (e.clientY - (rect.top + rect.height / 2)) * strength;
      const clamp = (v: number) => Math.max(-maxOffset, Math.min(maxOffset, v));
      setOffset({ x: clamp(dx), y: clamp(dy) });
    },
    [strength, maxOffset]
  );

  const onLeave = useCallback(() => {
    setHovering(false);
    setOffset({ x: 0, y: 0 });
  }, []);

  return (
    <div
      ref={ref}
      onMouseEnter={() => setHovering(true)}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      className={clsx("inline-flex", className)}
      style={{
        transform: `translate3d(${offset.x.toFixed(1)}px, ${offset.y.toFixed(1)}px, 0)`,
        transition: hovering
          ? "transform 140ms cubic-bezier(0.22, 1, 0.36, 1)"
          : "transform 480ms cubic-bezier(0.34, 1.56, 0.64, 1)",
      }}
    >
      {children}
    </div>
  );
}

/**
 * Measures the active child's bounding box relative to a container so a shared
 * indicator pill slides between items with spring physics (layoutId equivalent).
 */
export function useSlidingIndicator<T extends HTMLElement = HTMLElement>(activeKey: string | number) {
  const containerRef = useRef<T>(null);
  const itemRefs = useRef<Map<string | number, HTMLElement | null>>(new Map());
  const [rect, setRect] = useState<{ left: number; top: number; width: number; height: number; ready: boolean }>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    ready: false,
  });

  const setItemRef = useCallback(
    (key: string | number) => (el: HTMLElement | null) => {
      itemRefs.current.set(key, el);
    },
    []
  );

  const measure = useCallback(() => {
    const container = containerRef.current;
    const target = itemRefs.current.get(activeKey);
    if (!container || !target) {
      setRect((prev) => (prev.ready ? { ...prev, ready: false } : prev));
      return;
    }
    const cBox = container.getBoundingClientRect();
    const tBox = target.getBoundingClientRect();
    setRect({
      left: tBox.left - cBox.left,
      top: tBox.top - cBox.top,
      width: tBox.width,
      height: tBox.height,
      ready: true,
    });
  }, [activeKey]);

  useLayoutEffect(() => {
    measure();
  }, [measure]);

  useEffect(() => {
    const container = containerRef.current;
    const target = itemRefs.current.get(activeKey);
    const ro =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => measure()) : null;
    if (ro && container) ro.observe(container);
    if (ro && target) ro.observe(target);

    let cancelled = false;
    if (typeof document !== "undefined" && "fonts" in document) {
      document.fonts.ready.then(() => {
        if (!cancelled) measure();
      });
    }
    window.addEventListener("resize", measure);
    return () => {
      cancelled = true;
      ro?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure, activeKey]);

  return { containerRef, setItemRef, rect };
}

/** Animated monochrome pulse waveform logo icon (idle + playful hover bounce). */
export function PulseWaveform({ size = 18, activeHover = false }: { size?: number; activeHover?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={clsx("overflow-visible transition-transform duration-300 ease-spring", activeHover && "scale-110")}
      aria-hidden
    >
      <path
        d="M2.5 12h3.4l2.3-5.8 3.6 11.6 3-7.6 1.9 1.8h4.8"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={clsx(
          "origin-center transition-all duration-300 ease-spring",
          activeHover ? "animate-pulse-wave" : ""
        )}
      />
      <circle
        cx="21.5"
        cy="12"
        r="1.6"
        fill="currentColor"
        className={clsx("transition-transform duration-300 ease-spring", activeHover ? "scale-125" : "animate-pulse")}
      />
    </svg>
  );
}

/** Animated checkmark that draws in with a spring curve when rendered. */
export function AnimatedCheckmark({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={className} aria-hidden>
      <path
        d="M3.2 8.4L6.4 11.6L12.8 4.8"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray="24"
        strokeDashoffset="24"
        className="animate-check-draw"
      />
    </svg>
  );
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export interface SelectOption {
  value: string;
  label: string;
  meta?: string;
}

/**
 * Custom sleek monochrome dropdown featuring circular initials avatars
 * and spring open/close animation.
 */
export function MonochromeSelect({
  value,
  onChange,
  options,
  placeholder = "Select…",
  id,
}: {
  value: string;
  onChange: (val: string) => void;
  options: SelectOption[];
  placeholder?: string;
  id?: string;
}) {
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(() => Math.max(0, options.findIndex((o) => o.value === value)));
  const rootRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    const idx = options.findIndex((o) => o.value === value);
    if (idx >= 0) setHighlighted(idx);
  }, [value, options]);

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === "Escape") {
      setOpen(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) setOpen(true);
      else setHighlighted((h) => (h + 1) % Math.max(1, options.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) setOpen(true);
      else setHighlighted((h) => (h - 1 + options.length) % Math.max(1, options.length));
    } else if (e.key === "Enter" && open && options[highlighted]) {
      e.preventDefault();
      onChange(options[highlighted].value);
      setOpen(false);
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={onKeyDown}
        className={clsx(
          "flex w-full items-center justify-between gap-2.5 rounded-xl border bg-white px-3 py-2 text-left text-sm transition-all duration-200 ease-spring",
          open
            ? "border-[1.5px] border-ink -translate-y-px shadow-tactile-sm"
            : "border-paper-border hover:border-ink/40"
        )}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink font-mono text-[10px] font-bold text-white">
            {selected ? getInitials(selected.label) : "?"}
          </span>
          <span className="truncate font-medium text-ink">{selected ? selected.label : placeholder}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {selected?.meta && (
            <span className="rounded-md border border-paper-border bg-paper-soft px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-muted">
              {selected.meta}
            </span>
          )}
          <ChevronDown
            size={15}
            className={clsx("text-ink-faint transition-transform duration-300 ease-spring", open && "rotate-180 text-ink")}
          />
        </span>
      </button>

      {open && (
        <ul
          role="listbox"
          className="animate-pop-in absolute left-0 right-0 z-40 mt-2 max-h-60 overflow-auto rounded-xl border-[1.5px] border-ink bg-white p-1.5 shadow-tactile"
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value;
            const isHi = idx === highlighted;
            return (
              <li key={opt.value} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onMouseEnter={() => setHighlighted(idx)}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={clsx(
                    "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-all duration-150",
                    isSelected
                      ? "bg-ink text-white"
                      : isHi
                        ? "bg-paper-muted text-ink"
                        : "text-ink hover:bg-paper-muted"
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={clsx(
                        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold",
                        isSelected ? "bg-white text-ink" : "bg-ink/10 text-ink"
                      )}
                    >
                      {getInitials(opt.label)}
                    </span>
                    <span className="truncate font-medium">{opt.label}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    {opt.meta && (
                      <span
                        className={clsx(
                          "font-mono text-[10px]",
                          isSelected ? "text-white/70" : "text-ink-faint"
                        )}
                      >
                        {opt.meta}
                      </span>
                    )}
                    {isSelected && <Check size={14} strokeWidth={2.4} />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/**
 * Tactile numeric input with formatted JetBrains Mono numerals, quick-adjust - / + buttons,
 * and focus lift + 3px offset hard shadow.
 */
export function NumericStepperField({
  value,
  onChange,
  step = 1,
  min = 0,
  prefix,
  suffix,
  hint,
}: {
  value: number;
  onChange: (next: number) => void;
  step?: number;
  min?: number;
  prefix?: string;
  suffix?: string;
  hint?: string;
}) {
  const [focused, setFocused] = useState(false);

  function adjust(delta: number) {
    const next = Math.max(min, (Number.isFinite(value) ? value : 0) + delta);
    onChange(next);
  }

  return (
    <div>
      <div
        className={clsx(
          "flex items-center overflow-hidden rounded-xl border bg-white transition-all duration-200 ease-spring",
          focused
            ? "border-[1.5px] border-ink -translate-y-px shadow-tactile-sm"
            : "border-paper-border hover:border-ink/40"
        )}
      >
        <button
          type="button"
          onClick={() => adjust(-step)}
          disabled={value <= min}
          aria-label="Decrease"
          className="flex h-10 w-9 shrink-0 items-center justify-center border-r border-paper-line text-ink-muted transition-colors hover:bg-paper-muted hover:text-ink active:bg-ink active:text-white disabled:opacity-30"
        >
          <Minus size={13} strokeWidth={2.4} />
        </button>

        <div className="flex min-w-0 flex-1 items-center gap-1 px-2.5">
          {prefix && <span className="font-mono text-xs font-semibold text-ink-faint">{prefix}</span>}
          <input
            type="number"
            min={min}
            value={Number.isFinite(value) ? value : 0}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChange={(e) => {
              const parsed = Number(e.target.value);
              onChange(Number.isFinite(parsed) ? Math.max(min, parsed) : min);
            }}
            className="w-full min-w-0 bg-transparent py-2 font-mono text-sm font-semibold text-ink outline-none tnum"
          />
          {suffix && <span className="shrink-0 font-mono text-[11px] text-ink-faint">{suffix}</span>}
        </div>

        <button
          type="button"
          onClick={() => adjust(step)}
          aria-label="Increase"
          className="flex h-10 w-9 shrink-0 items-center justify-center border-l border-paper-line text-ink-muted transition-colors hover:bg-paper-muted hover:text-ink active:bg-ink active:text-white"
        >
          <Plus size={13} strokeWidth={2.4} />
        </button>
      </div>
      {hint && <div className="mt-1 font-mono text-[10px] text-ink-faint">{hint}</div>}
    </div>
  );
}
