import type { Currency } from "./types";

// Per-client figures are shown in the client's own currency.
// Portfolio-level totals normalise to a single base (USD) so mixed-currency
// books still sum to something meaningful. Rate is a fixed demo constant.
export const FX_TO_USD: Record<Currency, number> = {
  USD: 1,
  INR: 1 / 83,
};

const SYMBOL: Record<Currency, string> = { USD: "$", INR: "₹" };
const LOCALE: Record<Currency, string> = { USD: "en-US", INR: "en-IN" };

/** Convert an amount in `currency` to the USD base (for portfolio totals). */
export function toUSD(amount: number, currency: Currency = "USD"): number {
  return amount * (FX_TO_USD[currency] ?? 1);
}

/** Convert a USD-base amount into `currency` (for per-client display of USD costs). */
export function fromUSD(amountUSD: number, currency: Currency = "USD"): number {
  return amountUSD / (FX_TO_USD[currency] ?? 1);
}

/** Format an amount in its own currency, e.g. "$6,500" or "₹2,50,000". */
export function formatMoney(amount: number, currency: Currency = "USD"): string {
  return `${SYMBOL[currency]}${Math.round(amount).toLocaleString(LOCALE[currency])}`;
}
