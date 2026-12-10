import type { ServiceKey } from "./types";

/** Default pitch hours per service, used when onboarding a new client. */
export const PITCH_HOURS: Record<ServiceKey, number> = {
  technical: 3,
  content: 3,
  offpage: 2,
  aisearch: 4,
  local: 2,
  digitalpr: 4,
  cro: 3,
};

/** Indicative monthly price per unit, prefilled in onboarding (editable). */
export const DEFAULT_PRICE: Record<ServiceKey, number> = {
  technical: 700,
  content: 900,
  offpage: 800,
  aisearch: 1200,
  local: 500,
  digitalpr: 1500,
  cro: 1000,
};
