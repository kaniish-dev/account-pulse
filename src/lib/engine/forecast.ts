import type {
  Client,
  ForecastResult,
  ForecastCheck,
  ForecastModelWeight,
} from "../types";

// ── Low-level helpers ──────────────────────────────────────────

function mean(xs: number[]): number {
  if (xs.length === 0) return 0;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

function rms(xs: number[]): number {
  if (xs.length === 0) return 0;
  return Math.sqrt(mean(xs.map((x) => x * x)));
}

// The three simple models. Each predicts clicks for month index `t`
// using ONLY history before t (h[0..t-1]).
function predNaive(h: number[], t: number): number {
  return h[t - 1];
}

function predTrend(h: number[], t: number): number {
  const deltas: number[] = [];
  for (let i = Math.max(1, t - 3); i <= t - 1; i++) deltas.push(h[i] - h[i - 1]);
  return h[t - 1] + mean(deltas);
}

function predYoY(h: number[], t: number): number {
  if (t < 13) return predNaive(h, t);
  const ratios: number[] = [];
  for (let k = t - 3; k <= t - 1; k++) {
    if (k - 12 >= 0 && h[k - 12] > 0) ratios.push(h[k] / h[k - 12]);
  }
  const g = ratios.length ? mean(ratios) : 1;
  return h[t - 12] * g;
}

type ModelKey = "naive" | "trend" | "yoy";
const MODELS: { key: ModelKey; label: string; fn: (h: number[], t: number) => number }[] = [
  { key: "naive", label: "Last month", fn: predNaive },
  { key: "trend", label: "3-month trend", fn: predTrend },
  { key: "yoy", label: "Year-on-year", fn: predYoY },
];

const Z90 = 1.645; // one-sided 90% normal quantile → ±Z for a 90% band

// Mean absolute error of one model over the 3 checked months before t.
function maeOver(h: number[], t: number, fn: (h: number[], tt: number) => number): number {
  const errs: number[] = [];
  for (let m = Math.max(1, t - 3); m <= t - 1; m++) errs.push(Math.abs(h[m] - fn(h, m)));
  const v = mean(errs);
  return v <= 0 ? 1 : v; // guard against divide-by-zero
}

// Weights ∝ 1 / MAE over the last 3 checked months (self-correction).
function inverseMaeWeights(h: number[], t: number): Record<ModelKey, number> {
  const inv = MODELS.map((m) => ({ key: m.key, v: 1 / maeOver(h, t, m.fn) }));
  const sum = inv.reduce((a, b) => a + b.v, 0);
  const out = {} as Record<ModelKey, number>;
  inv.forEach((i) => (out[i.key] = i.v / sum));
  return out;
}

// ── Main engine ────────────────────────────────────────────────

export function forecastClient(client: Client): ForecastResult {
  const h = client.history.map((p) => p.clicks);
  const months = client.history.map((p) => p.month);
  const n = h.length;
  const firstCheck = 13; // need a year of history for the YoY model

  const checks: ForecastCheck[] = [];
  const errors: number[] = []; // combined-model errors, in check order
  let driftDetected = false;
  let driftIndex = -1; // month index where drift was flagged
  let postDriftErrors: number[] = [];

  const weightsAt = (t: number): Record<ModelKey, number> => {
    const driftActive = driftIndex >= 0 && t - driftIndex <= 3;
    if (driftActive && postDriftErrors.length < 2) {
      // Fastest-adapting model (naive) takes full weight right after drift.
      return { naive: 1, trend: 0, yoy: 0 };
    }
    return inverseMaeWeights(h, t);
  };

  const rangeErrorsAt = (): number[] => {
    if (driftIndex >= 0 && postDriftErrors.length > 0) return postDriftErrors.slice(-6);
    return errors.slice(-6);
  };

  for (let t = firstCheck; t < n; t++) {
    const w = weightsAt(t);
    const combined =
      w.naive * predNaive(h, t) + w.trend * predTrend(h, t) + w.yoy * predYoY(h, t);
    const actual = h[t];
    const err = actual - combined;

    const spread = Z90 * rms(rangeErrorsAt());
    const lower = Math.max(0, Math.round(combined - spread));
    const upper = Math.round(combined + spread);

    checks.push({
      month: months[t],
      actual,
      predicted: Math.round(combined),
      lower,
      upper,
      inRange: actual >= lower && actual <= upper,
      error: Math.round(err),
      absPctError: actual > 0 ? Math.abs(err) / actual : 0,
    });

    errors.push(err);
    if (driftIndex >= 0 && t - driftIndex >= 0) postDriftErrors.push(err);

    // Evaluate drift for subsequent months: WAPE(last 3) > 2 × WAPE(prior 3) and > 10%.
    if (!driftDetected && errors.length >= 6) {
      const last3 = checks.slice(-3);
      const prev3 = checks.slice(-6, -3);
      const wape = (cs: ForecastCheck[]) => {
        const sa = cs.reduce((a, c) => a + c.actual, 0);
        const se = cs.reduce((a, c) => a + Math.abs(c.error), 0);
        return sa > 0 ? se / sa : 0;
      };
      const recent = wape(last3);
      const earlier = wape(prev3);
      if (recent > 2 * earlier && recent > 0.1) {
        driftDetected = true;
        driftIndex = t;
        postDriftErrors = [];
      }
    }
  }

  // Not enough history to validate yet (needs ~a year before the first check).
  if (checks.length === 0) {
    const last = n > 0 ? h[n - 1] : 0;
    const f0 = n >= 2 ? (predNaive(h, n) + predTrend(h, n)) / 2 : last;
    const spread0 = Math.round(f0 * 0.15);
    return {
      clientId: client.id,
      nextMonth: n > 0 ? addMonth(months[n - 1]) : "—",
      forecast: Math.round(f0),
      lower: Math.max(0, Math.round(f0 - spread0)),
      upper: Math.round(f0 + spread0),
      reliable: false,
      reliabilityReason: "Not enough history yet — the self-correcting range needs about a year of data.",
      driftDetected: false,
      driftMonth: null,
      driftReason: "No forecasts checked yet.",
      weights: MODELS.map((m) => ({ key: m.key, label: m.label, weight: m.key === "naive" ? 1 : 0, mae: 0 })),
      checks: [],
      wape: 0,
      bias: 0,
      baselineWape: 0,
      usingCorrection: false,
    };
  }

  // ── Accuracy over the last six checks ──
  const last6 = checks.slice(-6);
  const sumActual6 = last6.reduce((a, c) => a + c.actual, 0) || 1;
  const wape = last6.reduce((a, c) => a + Math.abs(c.error), 0) / sumActual6;
  const bias = last6.reduce((a, c) => a + c.error, 0) / sumActual6;

  // Equal-weight baseline over the same six months.
  let baselineAbs = 0;
  for (const c of last6) {
    const t = months.indexOf(c.month);
    const eq = (predNaive(h, t) + predTrend(h, t) + predYoY(h, t)) / 3;
    baselineAbs += Math.abs(c.actual - eq);
  }
  const baselineWape = baselineAbs / sumActual6;
  const usingCorrection = wape <= baselineWape;

  // ── Next-month forecast ──
  const t = n;
  const w = weightsAt(t);
  const nextForecast =
    w.naive * predNaive(h, t) + w.trend * predTrend(h, t) + w.yoy * predYoY(h, t);
  const spread = Z90 * rms(rangeErrorsAt());
  const lower = Math.max(0, Math.round(nextForecast - spread));
  const upper = Math.round(nextForecast + spread);

  const inRangeCount = last6.filter((c) => c.inRange).length;
  const recentDrift = driftIndex >= 0 && n - driftIndex <= 3;
  const reliable = inRangeCount >= 4 && !recentDrift;
  const reliabilityReason = recentDrift
    ? "Within three months of a drift — the range is being rebuilt from post-drift data."
    : inRangeCount < 4
      ? `Only ${inRangeCount} of the last 6 actuals fell inside the range.`
      : `${inRangeCount} of the last 6 actuals fell inside the range.`;

  const weights: ForecastModelWeight[] = MODELS.map((m) => ({
    key: m.key,
    label: m.label,
    weight: w[m.key],
    mae: Math.round(maeOver(h, t, m.fn)),
  }));

  const driftReason = driftDetected
    ? `Recent error roughly doubled versus the prior baseline around ${months[driftIndex]}. Older errors discarded; the fastest model took over until two fresh errors existed.`
    : "No drift: recent error is in line with the earlier baseline.";

  // Project the next month label.
  const nextMonth = addMonth(months[n - 1]);

  return {
    clientId: client.id,
    nextMonth,
    forecast: Math.round(nextForecast),
    lower,
    upper,
    reliable,
    reliabilityReason,
    driftDetected,
    driftMonth: driftIndex >= 0 ? months[driftIndex] : null,
    driftReason,
    weights,
    checks,
    wape,
    bias,
    baselineWape,
    usingCorrection,
  };
}

function addMonth(label: string): string {
  const [y, m] = label.split("-").map(Number);
  const d = new Date(y, m - 1, 1);
  d.setMonth(d.getMonth() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
