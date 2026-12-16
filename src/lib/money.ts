import type { Currency } from "./types";

// Exchange rate constant for normalizing USD-denominated contracts into INR.
export const INR_PER_USD = 83;
export const FX_TO_USD: Record<Currency, number> = {
  USD: 1,
  INR: 1 / INR_PER_USD,
};

/** Convert an amount in `currency` to the USD base (for internal engine weights). */
export function toUSD(amount: number, currency: Currency = "USD"): number {
  return amount * (FX_TO_USD[currency] ?? 1);
}

/** Convert a USD-base amount into `currency`. */
export function fromUSD(amountUSD: number, currency: Currency = "USD"): number {
  return amountUSD / (FX_TO_USD[currency] ?? 1);
}

/** Convert any amount (`USD` or `INR`) into Indian Rupees (`INR`). */
export function toINR(amount: number, currency: Currency = "USD"): number {
  return currency === "INR" ? amount : amount * INR_PER_USD;
}

/** Format any amount strictly in Indian Rupees (`₹`), e.g. "₹3,00,000" or "-₹1,00,845". */
export function formatINR(amount: number, sourceCurrency: Currency = "INR"): string {
  const val = Math.round(toINR(amount, sourceCurrency));
  const formatted = Math.abs(val).toLocaleString("en-IN");
  return val < 0 ? `-₹${formatted}` : `₹${formatted}`;
}

/** Format an amount in Indian Rupees (`₹`), normalizing USD amounts into INR automatically. */
export function formatMoney(amount: number, currency: Currency = "USD"): string {
  return formatINR(amount, currency);
}
