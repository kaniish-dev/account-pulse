import type { ServiceKey } from "./types";

/** Default pitch effort reference (deprecated — unused in delivery-based scoring). */
export const PITCH_HOURS: Record<ServiceKey, number> = {
  technical: 0,
  content: 0,
  offpage: 0,
  aisearch: 0,
  local: 0,
  gmb: 0,
  aso: 0,
  digitalpr: 0,
  cro: 0,
};

/** Indicative monthly price per unit, prefilled in onboarding and gap expansion plans. */
export const DEFAULT_PRICE: Record<ServiceKey, number> = {
  technical: 700,
  content: 900,
  offpage: 800,
  aisearch: 1200,
  local: 500,
  gmb: 600,
  aso: 950,
  digitalpr: 1500,
  cro: 1000,
};
