# Account Pulse

**Team 6 · AI Forge 2.0 · O Positive**

One AI tool that reads every client's **results, relationship and workload**, then tells the account
manager what to do next — **rescue, retain or expand** — and drafts the message. The maths is done by
rules; the AI only handles the judgment.

> Use AI for judgment. Use rules for everything else.

---

## Run it locally

```bash
npm install
npm run dev
```

Open **http://localhost:3000**. No keys needed — it runs on the built-in sample dataset with dev
auth (click **Enter the demo**).

---

## Architecture (the deck's "kitchen", done properly)

| Layer | Here | Deck |
| --- | --- | --- |
| Frontend | Next.js (App Router) + Tailwind | The menu/table |
| API / backend | Next.js route handlers + `src/lib/engine` | The kitchen — fixed recipes |
| Database | Supabase (ready; sample data today) | The pantry |
| Auth | Firebase (ready; dev fallback today) | Login + roles |
| AI model | `/api/draft` (drafts only) | The guest chef — creative work only |

**All the maths is deterministic** and lives in `src/lib/engine`:

- `health.ts` — weighted 5-parameter score, missing-input rescaling
- `forecast.ts` — challenge 1.3: 3 models, inverse-error weighting, drift detection, 90% range, reliability flag, baseline comparison
- `opportunities.ts` — challenge 2.3: adoption vs delivery gaps, acceptance probability, expected value, EV/hour ranking within AM free hours
- `workload.ts` — hours vs plan, 80% alert, repeated-request detection
- `actions.ts` — the rescue/retain/expand decision table

The **only** AI step is writing the four drafts (rescue plan, wins summary, add-on pitch, scope note),
built as the "AI sandwich": rules feed clean input → AI writes → rules check the output.

---

## Onboarding

**Add client** (sidebar) walks through: client details → monthly scope → running add-ons →
**data sources** → review. Data comes in two ways:

- **Upload the centralized KPI sheet** (.csv or .xlsx). Weekly rows are summed into months
  automatically; you confirm which column is the month and which is the metric.
- **Connect GA4 and Search Console** — enter the property ID / site URL and connect.

New clients persist (to `.data/clients.json` locally, or Supabase when configured) and immediately
appear in the portfolio, forecast and opportunities. A client with no history yet shows its health
and action, and the forecast says it needs more data.

## Demo script (≈3 min)

1. **Portfolio** — one red, one amber, two+ green; KPIs (retainer at risk, expansion ready, unpaid hours).
2. **Forecasting → Cost Segregation** — sudden drop, **drift detected**, range flagged **unreliable**, self-correction beats the equal-weight baseline.
3. **Client → Vip Shaadi** — 3× free city-page requests → **convert to a paid add-on**; generate the pitch live.
4. **Client → any** — drag an account-manager slider and watch the **score, action and draft** update instantly.
5. **Add client** — onboard a new account, upload a KPI sheet or connect GA4/GSC, and watch it land in the portfolio.

---

## Go live (what to add)

Copy `.env.local.example` to `.env.local` and fill in:

- **Firebase Auth** — `NEXT_PUBLIC_FIREBASE_*` (console → Project settings → SDK config). Enables real
  login (email/password + Google); the dev login disappears automatically.
- **Supabase** — `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
  Run `supabase/schema.sql` once. Clients and the outcome log then read/write the database — one shared
  source of truth. (A loader for the sample clients is in `supabase/schema.sql`.)
- **AI model (optional)** — `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` to have a model write the drafts
  instead of templates. Without it, drafts are deterministic templates.
- **Google GA4 / GSC (optional)** — a Google OAuth client (client ID + secret) or a service account to
  turn the Connect buttons into real authorization and pull clicks/sessions on a schedule. Today,
  connecting records the property/site so the client is ready, and data comes from the uploaded sheet.

Nothing above changes the rules — settings live in one place, no rebuild.

---

## Roadmap

1. Client health **(this build)**
2. Upsell & cross-sell **(this build)**
3. Workload & profitability **(this build)**
4. Forecasting **(this build — challenge 1.3)**
5. Learning & leadership view — learn acceptance weights from the recorded outcome log; agency-wide dashboard

## Honest limits

- Runs on a built-in sample dataset; no live Search Console / GA4 / Ahrefs connections yet.
- Acceptance probabilities and pitch hours are rule-based estimates (no pitch history to learn from yet).
- Outcomes are kept in memory until Supabase is wired.
- All clients and figures are fictional.
