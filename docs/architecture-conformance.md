# Account Pulse — Architecture Conformance

How the current Account Pulse build maps against O Positive's "Context Package Prompt Builder"
architecture (the meta prompt). Honest status, no spin.

## The one thing to understand first

The meta prompt describes a **production context package**: a staged, gated process that produces
CLAUDE.md, agents, skills, hooks, settings, git hooks, CI/CD, migrations, tests, housekeeping, memory
and docs, and then builds the app phase by phase behind protected `main`.

Account Pulse today is a **hackathon prototype**: a single Next.js app built fast to demo the idea at
AI Forge 2.0. It deliberately followed the architecture's **principles** (rules-first, AI only for
judgment, seams, typed engine) but not its **production scaffolding** (git, CI/CD, tests, migrations).

So the right reading is not "pass or fail". It is: the *thinking* already matches the architecture;
the *plumbing* is the gap, and the meta prompt (with the idea now filled in) is exactly how you build
that plumbing properly when you decide to productionize.

## Where the prototype already follows the architecture

| Principle | Status | Evidence in the build |
|---|---|---|
| "Use AI for judgment, rules for everything else" | Met | All scoring/forecast/opportunity/workload maths are deterministic functions in `src/lib/engine/*`. The only AI step is message drafting. |
| Seams, not systems | Met | Auth (Firebase), DB (Supabase), LLM (drafts) and data sources (GA4/GSC/sheet) are all behind seams with local fallbacks. |
| Typed code | Met | TypeScript throughout, shared domain types in `src/lib/types.ts`, `tsc --noEmit` clean. |
| Local-first, runs with no accounts | Met | Demo auth + seed/in-memory/file store; the app runs with zero secrets. |
| Right-sized stack | Met | Next.js + TypeScript + Tailwind matches the default stack for a small/medium app. |
| Design system (central tokens) | Partial | Monochrome tokens in `globals.css` + `tailwind.config.ts`, but no central brand file (logo, fonts, voice) or generated favicons/OG. |
| Validated boundaries | Partial | API routes validate some input; not yet a typed schema (e.g. zod) at every boundary. |
| Data model survives roadmap | Partial | Types anticipate add-ons and data sources, but there is no `owner_id`/`org_id` yet. |

## Where the prototype does not yet follow the architecture (expected for a prototype)

| Non-negotiable in the architecture | Status | What it would take to align |
|---|---|---|
| Version control (git from day 1) | Gap | The project folder is not a git repo. `git init`, first commit on `main`. |
| Not in OneDrive/Downloads | Gap | The project lives in `OneDrive\Desktop`; the architecture says never OneDrive. Move to e.g. `C:\code\account-pulse`. |
| Unit + integration + e2e tests from day 1 | Gap | No test runner yet. Add Vitest for the engine (golden-master on seed data) and Playwright for the core flows. |
| Versioned migrations + ORM | Gap | `supabase/schema.sql` exists but there is no migration tool or ORM; the fallback is a JSON file. |
| CI on every PR, protected `main` | Gap | No GitHub repo, no CI/CD, no branch protection or compensating controls. |
| Git hooks (lefthook) + Claude Code hooks | Gap | None installed. |
| `/kickoff`, START-HERE, `/plan`, `/phase-done`, memory, ADRs | Gap | None of the context-package files exist; the app was built directly, not from a package. |
| Housekeeping, Renovate, LICENSE/SECURITY/CONTRIBUTING | Gap | Not present. |
| Windows-first scripts in Node `.mjs` | Partial | One `scripts/verify.mts`; no `.mjs` hook/script convention, no `.gitattributes`/`.editorconfig`. |
| Env schema fail-fast in staging/prod | Partial | `.env.local.example` exists; env reads are lenient by design (fallbacks) with no typed fail-fast. |
| SEO/GEO | N/A at MVP | Internal tool behind login; `noindex` is the correct default. Applies only if a public page ships. |
| Auth provider default (Clerk) | Deviation | Uses Firebase, not the default Clerk. Legitimate, but should be recorded as an ADR. |

## Recommended path (one decision for you)

1. **Keep the prototype as-is for the AI Forge demo.** It already demonstrates the idea and the
   rules-first principle, which is what the judges and your manager's deck care about. Rebuilding it
   into the full production package now would not make the demo better and would burn hackathon time.
2. **When you decide to productionize**, run the filled meta prompt
   (`docs/account-pulse-context-package-prompt.md`) in a fresh Claude chat. It will interview you,
   research, propose the architecture at Gate 2, then generate the real context package. Claude Code
   then rebuilds Account Pulse from that package, phase by phase, carrying over the engine (which is
   already the hard part and already aligned).
3. If you want a **middle option** for the demo, the two highest-value, lowest-risk alignment steps
   that do not disrupt anything are: (a) `git init` + a first commit so there is version history, and
   (b) Vitest golden-master tests over the engine seed data (the engine is pure, so this is quick and
   proves the "rules are correct and stable" claim). Everything else (CI/CD, migrations, hooks,
   kickoff) belongs in the real productionization pass, not the hackathon.

## Bottom line

The architecture is a process for building production software; Account Pulse is a prototype that
already honors its core principle. The idea is now embedded in the meta prompt, so the production
package can be generated whenever you choose. Nothing about the prototype contradicts the
architecture; it simply has not run the process yet.
