# Account Pulse — Product Requirements Document (PRD)

**Team:** Team 6 · AI Forge 2.0 (O Positive)
**Status:** Hackathon prototype (working)
**Owner:** _[your name]_
**Last updated:** 11 Dec 2026

---

## 1. One-liner

**Account Pulse reads three signals per client — results, relationship, and workload — and tells the account manager the one action to take next (rescue, retain, or expand), with a ready-to-send message.**

Guiding principle: **"Use AI for judgment. Use rules for everything else."**

---

## 2. Problem

At an agency, account managers (AMs) juggle many clients at once. By the time a client is visibly unhappy, it's usually too late — the churn conversation has already started. At the same time, healthy clients who are ready to buy more quietly go un-pitched because no one flagged the opportunity.

The information to prevent both already exists (rankings/traffic, delivery vs contract, the AM's own read of the relationship) — but it's scattered across tools and heads, and nobody turns it into a **decision**.

### Pain points
- **Surprise churn** — risk is noticed only when the client complains or gives notice.
- **Missed upsell/cross-sell** — no systematic flag for "this client is ready to expand."
- **Scope creep / unpaid work** — free out-of-scope requests pile up invisibly, hurting profitability.
- **Inconsistent judgement** — "who's at risk?" depends on which AM you ask.

---

## 3. Target users

| User | Need |
|------|------|
| **Account Manager** | A daily shortlist of which clients need attention and exactly what to do. |
| **Team Lead / Head of Accounts** | Portfolio view — how much retainer is at risk, where the growth is, who to escalate. |
| **Agency leadership** | Early warning before a client churns; evidence-based account decisions. |

Built first for **O Positive's own SEO account teams**.

---

## 4. Goals & non-goals

### Goals
- Turn three signals per client into **one clear, defensible action**.
- Make the scoring **deterministic and auditable** — same inputs always give the same result.
- Give the AM a **drafted outreach message** so the recommended action takes seconds, not an hour.
- Surface **portfolio-level** risk and growth at a glance.

### Non-goals (for the hackathon)
- Not a CRM — it reads signals, it doesn't replace client records.
- Not auto-sending anything — the AM always reviews and sends the message.
- No ML model training — scoring is explicit rules, not a black box.

---

## 5. Core principle & architecture

> **AI for judgment. Rules for everything else.**

- **Deterministic rules engine (TypeScript)** does *all* the maths — health scoring, banding, workload, opportunity ranking, and the final action. No randomness, fully unit-tested.
- **AI is used only to draft the outreach message** (rescue / wins / pitch tone) — never to decide the score or the action.

This is the key design decision: the *decision* a mentor or a client could challenge is always traceable to explicit rules; AI is confined to the one job it's genuinely better at — writing a human-sounding first draft.

```
Client signals ──▶ Rules engine ──▶ Health band + Recommended action ──▶ AI drafts the message ──▶ AM reviews & sends
   (data)            (judgment: rules)                                        (judgment: AI)         (human in the loop)
```

---

## 6. How the scoring works (the engine)

### 6.1 Health score (0–100) — weighted
| Signal | Weight | Source |
|--------|:------:|--------|
| Performance (clicks vs target, last 3 months) | 30% | Data |
| Relationship | 25% | AM reading |
| Delivery (delivered vs contracted) | 20% | Data |
| Communication | 15% | AM reading |
| Commercial | 10% | AM reading |

- **Performance** maps the last-3-month click-to-target ratio onto 0–100 (0.6× target → 0, 1.1× → 100), with a penalty if the whole forecast range sits below next month's target.
- **Delivery** = delivered vs contracted across bought services.
- **Missing input** (e.g. a just-onboarded client with no history) is treated as *missing, not zero* — the remaining weights are **rescaled** so new clients aren't unfairly punished.

### 6.2 Health bands
| Band | Score | Meaning |
|------|:-----:|---------|
| 🟢 Green | ≥ 75 | Healthy |
| 🟠 Amber | 55–74 | Stable but watch |
| 🔴 Red | < 55 | At risk |

Each client also gets a **plain-English reason** ("At risk — performance is dragging the score down (32/100)").

### 6.3 The decision table → one action
The recommended action is **health band × workload (within plan vs over plan)**:

| Band | Within plan | Over plan |
|------|-------------|-----------|
| 🔴 Red | **Build a rescue plan** | **Escalate to leadership** (losing money *and* may churn) |
| 🟠 Amber | **Send a wins summary** | **Wins summary + scope reminder** |
| 🟢 Green | **Pitch** the top opportunity (if adoption gap) / else keep warm | **Convert** repeated free requests into a paid add-on |

Every action carries a one-line rationale, and tells the AI which tone of message to draft (**rescue / wins / pitch**).

---

## 7. Features (scope)

### Must-have (built)
1. **Add Client** — onboard a client and its signals.
2. **Client Health** — dashboard of every client: score, band (🟢/🟠/🔴), reason, and the one recommended action.
3. **Client detail** — full signal breakdown + the AI-drafted outreach message for that action.
4. **Upsell / Cross-Sell** — ranked opportunities with expected value and acceptance probability.
5. **Workload / Profitability** — unpaid (out-of-scope) hours, over-plan clients, estimated unpaid value.
6. **Forecasting** — projected trend per client (with an empty-state for new clients).

### Nice-to-have (future)
- Live data pulls (GSC / rank tracker / time-tracking) instead of seeded data.
- One-click "send" via email integration.
- Historical tracking of band changes over time.
- Multi-team / permissions.

---

## 8. Supporting details

- **Multi-currency** — each client is priced in its own currency (₹ for Indian clients, $ otherwise); portfolio totals normalise to USD so a mixed book still sums correctly.
- **Auth** — Firebase (Email/Password + Google), with a demo-mode fallback so the app runs without keys for judging.
- **Data** — Supabase (Postgres) in production, with a seeded dataset fallback for the demo.

---

## 9. Tech stack

- **Frontend:** Next.js 14.2 (App Router), React 18.3, TypeScript 5.6
- **Styling:** Tailwind CSS 3.4, lucide-react (icons), Recharts (charts)
- **Engine:** custom deterministic rules in TypeScript (no ML library)
- **Auth:** Firebase Auth 10.14 · **Data:** Supabase 2.45
- **Quality:** Vitest golden-master tests on the engine, `tsc` type-checking, ESLint, Git

---

## 10. Success metrics

| Metric | Target |
|--------|--------|
| Clients a lead can triage per morning | Whole book in < 5 min |
| Time to send a recommended message | < 1 min (draft is pre-written) |
| Early-warning lead time | Flag "red" **before** the client raises it |
| Scoring reproducibility | 100% — identical inputs → identical output (enforced by tests) |

---

## 11. Risks & mitigations

| Risk | Mitigation |
|------|------------|
| "AM reading" inputs are subjective | Keep them a minority of the weight (50% is hard data: performance + delivery); show the breakdown so it's challengeable. |
| Garbage-in data | Missing inputs are rescaled, not zeroed; reasons are shown so a wrong signal is visible. |
| AI message sounds off | AI only drafts; the AM always edits and sends. Never auto-sent. |
| Over-trusting the number | The band always ships with a human-readable reason and the underlying signals. |

---

## 12. The pitch line (for the mentor round)

> "Most teams would throw an LLM at this and hope. We did the opposite: **every decision is explicit, testable rules** — so it's auditable and reproducible — and we use AI only where it's actually better, writing the outreach message. That's **AI for judgment, rules for everything else.**"
