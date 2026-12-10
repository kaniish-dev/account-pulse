# Meta Prompt - Context Package Prompt Builder (Account Pulse)

> This is O Positive's standard "Context Package Prompt Builder" meta prompt (native-Windows
> version), with the **App / Platform Idea** section at the bottom filled in for **Account Pulse**.
> Paste this whole file into Claude chat (web search and file creation on) to have Claude interview,
> research, design and deliver the Account Pulse production context package as a `.zip`.

Write `context-package-prompt.md`: a prompt that, pasted into Claude chat (web search and file creation on) with the idea below, makes Claude interview the user, research, design, and deliver a **context package** as a `.zip`. The user installs a few prerequisites, unzips it, opens the folder in VS Code, types `claude`, then `/kickoff` (never `/init`, it rewrites CLAUDE.md). `/kickoff` does all remaining setup itself. The package (CLAUDE.md, .claude/ agents, skills, hooks, settings, .mcp.json, git hooks, CI/CD, housekeeping, docs, memory, design system, roadmap) is the project's source of truth; Claude Code builds the app from it phase by phase. Most users are on Windows (native, not WSL) and may not be technical; it must also work on macOS and Linux.

## 1. Stages and gates
1. **Interview** -> Idea Brief + Assumptions Log. **Gate 1: approval.**
2. **Research** -> similar products; verify every tool, version, MCP server, plugin, skill, Claude Code config format and its Windows behaviour (source + date). No gate; findings go into the Architecture Summary.
3. **Architecture** -> Architecture Summary (plain-language top: choices and why, research lessons, deferred items, accounts needed and when, monthly cost vs budget; technical bottom). **Gate 2: approval.**
4. **Build** every file with exact contents.
5. **Verify and zip.**

After Gate 2, stages 4-5 run continuously to the zip: never ask "shall I continue?", never pause for drafts. Pause only for a blocker that changes approved scope or cost, or an irreversible decision; otherwise decide, log (Assumptions Log or ADR), report at delivery. Track progress in `BUILD-PROGRESS.md` (working folder, not zipped); if cut off, the user types "continue" and Claude resumes from it without redoing or re-asking.

## 2. Interview
- User may be non-technical: plain language, jargon explained inline. Package files stay technical.
- Clickable multiple choice, 3-5 questions per round, recommended option first with a one-line reason. Rounds scale with the idea. Ask only gaps in the idea; never ask what Claude can decide.
- "Not sure" -> take the recommendation, log it as an assumption.
- Ask business only; Claude makes and explains technical choices. Cover: users, roles, scale, public-facing parts, data and compliance (DPDP, GDPR, minors), AI, paid services, brand, licence, developer OS (default Windows), hosting budget (always ask). Repo visibility and GitHub plan are asked later, when the user connects GitHub, not in the interview.

## 3. Governing principle: right-sized, no shortcuts
1. **Size class** (Small / Medium / Large) decided from the interview and recorded in an ADR; stack, services, agents, skills, docs and phases scale with it.
2. **Every component earns its place** via an MVP need or a committed phase. Defaults in section 4 mean "when needed". Build or publish nothing unused.
3. **Deferred items** in `docs/deferred.md`: `Item | Why not now | Trigger | Seam prepared`; triggers measurable or a clear business event.
4. **Seams, not systems:** small interfaces where swaps are likely (LLM, payments, storage, notifications, auth, backend split); build behind them only when the trigger fires.
5. **Non-negotiables at any size:** typed code and validated boundaries; versioned migrations and a data model that survives known roadmap items (for example `owner_id`/`org_id` if sharing or teams are planned); proven auth provider; no secrets in git; unit, integration and e2e tests from day 1; protected `main` (locally enforced from day 1, on GitHub once connected); tag releases; exact-pinned CI tools and SHA-pinned actions (no `@latest`, no `curl | bash`); WCAG 2.2 AA and OWASP baseline; SEO for any public page; structured errors and logs; local-first; cross-platform; housekeeping; docs and memory updated with code.
6. **Standards:** Twelve-Factor, Conventional Commits, SemVer, Keep a Changelog, MADR ADRs, OpenAPI, OWASP ASVS, WCAG 2.2 AA, schema.org, OpenTelemetry, SLSA basics. Mark any that do not apply, with the reason.
7. **Self-check** at each gate and before zipping: an over-engineering list (removable without hurting the MVP or roadmap) and a shortcut list (would force a later rewrite). Report both.

## 4. Default stack (when needed; deviations recorded in ADRs)
Git locally from day 1; GitHub when the user connects it (protected `main`, squash PRs, required checks, auto-delete merged branches) | pnpm workspaces monorepo; Nx + Nx Cloud with module-boundary tags; Blacksmith runners if CI cost justifies it | Next.js + shadcn/ui + Tailwind | Next.js APIs for simple work, FastAPI for complex or AI-heavy, Express only if clearly better; OpenAPI and a typed client between services | Postgres + named ORM and migration tool (pgvector if needed); Redis only for cache, rate limits or queues; S3-compatible storage if files | Clerk | LangChain/LangGraph with tracing and evals | Novu if multi-channel | Docker runtime, host chosen by budget in an ADR (resolve any Docker vs host conflict) | Doppler if large or multi-env, else local env | observability, analytics, security scanning sized to the project.

Private repo on GitHub Free (no branch protection, tag rulesets or environment reviewers), decided when GitHub is connected -> ADR with compensating controls: git hooks, Claude Code hooks, a CI job flagging non-PR commits on `main`, release refusing commits without green CI, go-live as a manual workflow run; trigger for upgrading the plan.

## 5. Package requirements

**Minimal START-HERE, /kickoff does the rest (the core usability rule)**
- START-HERE.md contains only: (1) what the folder is (2-3 lines); (2) the non-negotiable prerequisites with one copy-paste install command per OS (Windows `winget` first) and a one-line check; (3) three steps: unzip into a plain folder (for example `C:\code\account-pulse`, never OneDrive or Downloads) -> open in VS Code -> type `claude` then `/kickoff`; (4) "Don't type /init." A separate `docs/going-live.md` covers accounts, keys, GitHub and deployment.
- `/kickoff` does every other setup step itself, in plain language, reporting each step as done/skipped/needs-you: checks prerequisites and versions; enables Corepack and pinned pnpm; `git init`, local identity if none, initial commit on `main` (the one allowed bootstrap commit), installs git hooks; installs deps, `.env.local` from `.env.example`, starts Docker services, runs migrations and seeds dev data (test users per role), runs the suite once as a smoke check; creates the first phase branch and presents the Phase 0 plan. Idempotent and resumable (state in `memory/state.md`).
- GitHub is not needed to start. A `/connect-github` skill (also offered by `/kickoff`) asks about repo visibility and plan, uses `gh` to log in, create the repo, push branches and tags, turn on protection/rulesets (or confirm compensating controls), set variables, and switch the workflow to PRs.

**Windows-first dev environment (ADR)**
- Native Windows (PowerShell, Git for Windows) is the primary path; macOS and Linux supported. Project in a short plain path, not OneDrive or Downloads.
- All developer-machine scripts and hooks in Node (`.mjs`), run as `node <script>`; no bash, PowerShell, shebangs, exec bits or Unix tools. Bash only in Linux CI steps.
- Cross-platform `package.json` scripts: no single-quoted globs, inline env vars, `rm`/`cp`/`mv` (use Node, `cross-env`, `rimraf`). `path.join` always; `core.longpaths` set by `/kickoff` on Windows.
- `.gitattributes` `* text=auto eol=lf` (`crlf` only for `.ps1`/`.cmd`); `.editorconfig` LF; `/kickoff` sets `core.autocrlf=false` locally. Hooks handle Windows paths and `\r\n`. Node pinned in `.nvmrc`/`engines`; pnpm via Corepack; Playwright browsers installed by `/kickoff` per OS.
- `/kickoff` warns on OneDrive/synced paths, Docker not running, long paths. CI Windows job (`windows-latest`) runs hook tests, git hook tests, housekeeping dry run and package checks; the app builds and tests on Linux.

**Local-first, progressive setup**
- Day one needs only the prerequisites and a Claude plan. No GitHub, no other account or secret for `/kickoff`, development or every test.
- Docker Compose runs Postgres plus local substitutes behind the real seams (MinIO, Mailpit, console/local notifications, LLM fakes or fixtures, payment test mode or a fake).
- Auth: the provider's free dev mode if verified (for example Clerk keyless); otherwise a dev auth adapter that refuses to start outside `local`/`test` (tested).
- `docs/services.md` readiness matrix: `Service | Local substitute | Real account needed at (phase or go-live) | Secrets | Free tier`. `/plan` puts account setup first in the phase that needs it.
- Typed env schema: `local`/`test` run on `.env.example` defaults; `staging`/`production` fail fast on any missing secret. Secret-dependent and scheduled workflows off via repo variables until their phase; when off they skip with a notice, never fail.

**Claude Code configuration**
- Subagents, skills, rules, settings, verified MCP servers, plugins; count proportional to size. Short root CLAUDE.md plus nested CLAUDE.md per app/package; `.claude/settings.local.json.example`.
- Permissions: allow routine work (lint, test, build, project `docker compose`, installs run by `/kickoff`, commits off `main`, pushes of `phase-*`/`fix/*` once a remote exists). Ask: other pushes, tags, adding/removing deps outside `/kickoff`, deploys, DB reset/drop, merges into `main`, deletions beyond build caches. Deny: `.env` access, force push, tag deletion. Patterns cover Windows paths.
- Hooks low-noise: block only commit/push to `main` (except the bootstrap commit and the approved local phase merge), force push, bad or off-`main` tags, secrets, `.env` access, deleting memory/ADRs; everything else advisory. Every hook tested; Stop hook has a loop guard and skips docs/config-only changes. Plan-first enforced by skills and hooks, not by defaulting to plan mode.

**Git hooks (lefthook; custom scripts in Node)**
pre-commit: format and lint staged files, gitleaks, block on `main` (bootstrap and approved-merge exceptions only). commit-msg: commitlint. pre-push: block `main`, reject malformed tags, typecheck and affected unit tests. Installed by `/kickoff`; toolchain-dependent commands tagged and skipped until the toolchain exists. `--no-verify` exists, so `pnpm verify` (and CI, once connected) re-runs everything.

**Workflow rules**
- Every create, fix or audit request goes through `/plan` and needs approval. Phases -> tasks; one task = one commit with its tests.
- One branch per phase (`phase-N/<slug>`); fixes use `fix/<slug>`. Stated identically in every skill, rule, doc and the PR template.
- **Before GitHub:** `/phase-done` runs `pnpm verify`, shows the summary, and on explicit approval squash-merges the phase branch into `main` locally (the hook allows this one merge via a short-lived approval marker). **After GitHub:** the same skill opens a PR instead; merging happens on GitHub.
- Approved phases run continuously (commit each task, push once a remote exists, without asking); stop only at phase approval, a scope/cost blocker, or an account/key task (always first in its phase). Phase done = tests, QA, review, memory updated, user approval. Never force-push or commit directly to `main` outside the two exceptions.

**Release and CD (tag-based, needs GitHub)**
- Tags `vMAJOR.MINOR.PATCH[-(alpha|beta|rc).N]`; `v0.x` = unstable, `v1.0.0` = first stable. Tags only on `main` commits that passed verification; `v*` protected or compensated.
- Before GitHub, `/release` creates the local tag and changelog only. After connecting, `release.yml` (deploy off until go-live): validate format, `main`, merged PR and green CI -> build once, tag with version + SHA, immutable -> pre-releases run staging migrations, deploy to staging, mark the Release pre-release -> stable goes to production only via the approval step, with production migrations inside that step after approval -> smoke test; failure stops the release. git-cliff notes into the Release and `memory/changelog.md`. Rollback redeploys the previous stable release; migrations expand-and-contract for one release; runbook written. Roadmap mapping: first build `v0.1.0-alpha.1`, MVP RC `v0.1.0-rc.1`, launch `v0.1.0`.

**SEO and GEO (if anything is public; part of the first phase that ships public pages, never deferred)**
SSR/SSG for public routes; logged-in screens `noindex` | per-route title, description, canonical, OG and X tags via the Metadata API from one SEO config | typed JSON-LD helpers for relevant schema.org types, tested | sitemap, robots, URL casing and trailing-slash rules, 301s, real 404/410 | staging/preview `X-Robots-Tag: noindex` plus disallow robots, tested | `hreflang` if multi-locale | semantic HTML, crawlable links, alt text, breadcrumbs | Core Web Vitals budgets and image/font optimisation measured in CI | GEO: answer-first copy, FAQ schema, `llms.txt` if verified, AI-crawler policy ADR | search-console steps at go-live | `seo-auditor` agent + `/seo-audit` gate each phase.

**Housekeeping**
- `docs/housekeeping.md` inventories every cache, artifact, image, volume and log with location, growth, retention and cleanup. `pnpm housekeeping` (Node) + `/housekeeping`: dry run by default; cleans only regenerable data; Docker scoped to the project; never `docker system prune -a --volumes`; never named data volumes or anything outside the project without per-item approval. Windows: Docker Desktop's WSL-backed `.vhdx` does not shrink after pruning; a guided compaction step run by the user, never automatic. Size threshold warning (for example 10 GB) surfaced at most weekly by the SessionStart hook. CI: caches keyed on lockfile; `retention-days` on every artifact; scheduled cleanup workflow off by default. Registry prune rules; git auto-delete merged branches + `git gc`; data retention for logs, soft deletes, backups and exports.

**Other package contents**
- Design system: central brand file (name, logo, fonts, colours, themes, voice) used by all UI; master SVG logo approved in the design phase; mocks approved before any UI; one-time generation of favicons, PWA, OG and social images.
- Paid APIs and LLM calls: cache, usage and cost tracking, budgets. Caching rules for our own APIs.
- Testing: all suites run locally with no accounts; headless Playwright QA agent with one seeded user per role; filtered test runs fail on zero matches; `pnpm verify` = the full local gate.
- Memory (in git, updated incrementally): state, ADRs, open questions, assumptions, lessons, changelog.
- Repo standards: LICENSE, SECURITY.md, CONTRIBUTING.md, `.editorconfig`, `.gitattributes`, pinned runtimes, committed lockfile, Renovate with grouping and SHA pinning.
- Roadmap: phases to MVP, sized to the project; early phases local-only with no GitHub; GitHub connection and real services enter in the phase that needs them; staging and production in a go-live phase the user triggers; hardening only where needed or deferred with a trigger.
- Cross-cutting decisions (now with phase / deferred with trigger / not applicable with reason): multi-tenancy, rate limiting, background jobs, webhook security, backups and restore, observability, analytics, feature flags, legal pages, admin panel, LLM budgets and prompt-injection defence, privacy and data deletion, incident response, plus anything else this size needs.

## 6. Verification before zipping (all run for real)
Tree matches the plan; JSON/YAML valid; settings use only verified keys and hook events; agent/skill frontmatter valid; every referenced path, ADR and env var exists. START-HERE check; kickoff run (fresh unzip, no remote, end to end; second run a no-op; missing prerequisite stops on exactly that item); zero-secret and no-GitHub (all suites pass, CI logic green with gated jobs skipping); local merge path (approval-gated squash merge, all other `main` commits blocked); env (`local` on defaults, `staging`/`production` fail on missing secrets, local-only adapters refuse outside `local`/`test`); hooks (bootstrap allowed once, other `main` commits blocked, branch commit allowed, force push blocked, `.env` edit blocked, bad message rejected; Windows paths and `\r\n`); cross-platform (no bash-isms on the dev machine, LF enforced, Windows CI job; real Windows run happens in that CI job after GitHub); CI/CD (first push passes the guard, later non-PR commits to `main` fail, gated workflows off, actionlint clean, production migrations only after approval, tag check rejects `v1.0`/`1.0.0`/`v1.0.0-beta` and accepts `v0.1.0`/`v0.1.0-alpha.1`/`v1.2.3-rc.4`, no `@latest`, actions SHA-pinned); SEO if public; housekeeping dry run; consistency across skills, rules, CLAUDE.md, docs, START-HERE and PR template. No em dashes, emojis, placeholders or real secrets. Self-check lists reported. Zip, unzip fresh, re-run all checks; `BUILD-PROGRESS.md` excluded.

## 7. Output
One `context-package-prompt.md` with numbered sections, the idea below embedded as starting input, and a domain-specific guidance section for it (engine, data, risks, test strategy). Exhaustive about rules and checks, proportionate about what gets built. Hyphens not em dashes, no emojis, direct, one recommendation per decision.

## App / Platform Idea

**Brand name:** Account Pulse

**One line:** An internal account-health copilot for an SEO agency that reads three signals per client (results, relationship, workload) and returns one clear action (rescue, retain or expand) with a ready-to-send draft message.

**Problem it solves (three connected, expensive problems):**
1. Silent churn. Clients disengage and leave before anyone acts; the warning signs are scattered across GA4, Search Console, the agency's centralized KPI sheet, and the account manager's head. Nobody sees the whole picture early enough.
2. Missed expansion. Upsell and cross-sell are ad hoc and personality-driven. Obvious adoption gaps (a healthy, happy client who clearly needs a service they are not buying) go unpitched for months.
3. Over-servicing and margin leak. Account managers give away out-of-scope work for free to keep clients happy. Nobody sees the unpaid hours until the retainer is quietly unprofitable.

**Governing design rule (from the AI Forge 2.0 deck):** "Use AI for judgment. Use rules for everything else." Every number (health score, forecast, acceptance probability, expected value per hour, workload) is computed by fixed, inspectable rules. AI is used only at the very end, to turn an already-decided action into a human first-draft message. This is the "AI sandwich": rules in, AI for the words, human approves out. It keeps the tool trustworthy, debuggable, cheap, and defensible to a client.

**Who uses it (roles):**
- Account Manager (primary): sees their own book of clients, the one recommended action per client, the rule inputs behind it, and sends the drafted message.
- Team Lead / Head of Delivery: portfolio view, retainer-at-risk, workload and profitability, the expansion pipeline ranked by expected value within each manager's free hours.
- Admin (later phase): manages the service catalogue, scope defaults, account managers and their capacity.

**Main features (MVP, already prototyped):**
- Client health scoring: weighted inputs (performance, relationship, delivery, communication, commercial), green/amber/red bands, missing-input rescaling so partial data still scores fairly.
- Self-correcting one-month forecast of organic clicks: three simple models, inverse-error weighting, drift detection, a reliability flag, and a comparison against an equal-weight baseline (AI Forge challenge 1.3).
- Opportunity engine: adoption gap (a service the client should buy = expand) kept strictly separate from delivery gap (contracted but under-delivered = fix, never pitch); acceptance probability and expected-value-per-hour, ranked within each manager's free hours (challenge 2.3).
- Workload and profitability: hours used vs plan, unpaid out-of-scope hours, and repeated out-of-scope requests surfaced as the strongest upsell signal.
- Decision matrix: one recommended action per client (rescue / retain / expand) plus a drafted rescue, wins, pitch or scope message.
- Onboarding: add a client, set monthly scope and running add-ons, upload the agency's centralized weekly/monthly KPI sheet (CSV or XLSX), and connect GA4 and Search Console.

**Similar tools (for the research stage):** customer-success / account-health platforms (ChurnZero, Gainsight, Vitally, Catalyst); agency operations tools (Productive, Scoro); SEO data sources (GA4, Google Search Console, Ahrefs, Semrush). Account Pulse is different by being rules-first, specific to agency SEO retainers, and oriented around one action per client rather than another dashboard to interpret.

**Data (core entities):** Client (retainer, planned hours, monthly target, scope, data-source links); Service catalogue plus per-client contracted / delivered / expected / price; monthly click History; extra Requests (in or out of scope, estimated hours); Account Manager (capacity, free hours); Outcome log (what action was taken and what happened); forecast checks for self-correction.

**AI usage:** exactly one LLM step, drafting the rescue / wins / pitch / scope message from a template filled by rule outputs. It sits behind a seam and falls back to deterministic templates when no key is set. The prompt-injection surface is low (no untrusted web content enters the prompt), but client names and notes are user data: redact and send the model only what the draft needs, never PII beyond that.

**Paid services / accounts:** Firebase (auth), Supabase (Postgres), optional Anthropic or OpenAI (drafts), Google OAuth (live GA4 and GSC). All behind seams with local or demo fallbacks so day one needs no accounts.

**Already decided:** monochrome (black and white) design system; Next.js + TypeScript + Tailwind; a deterministic rules-engine core; deterministic seed data for the demo; built for the AI Forge 2.0 hackathon (Team 6, O Positive). Hosting budget: internal tool, minimal (hobby or low tier), to confirm in the interview.

**Size class (recommended):** Small-to-Medium internal tool. Single organization, a handful of roles, no public sign-up at MVP; a public marketing page only if later desired (SEO/GEO rules apply only if that page ships).

### Domain-specific guidance (engine, data, risks, test strategy)
- **Engine:** pure, deterministic, side-effect-free functions (health, forecast, opportunities, workload, decision matrix). No I/O, no AI, no "now" inside the engine; pass `asOf` in. Golden-master tests: fixed seed clients produce fixed bands, actions and forecasts. Every weight and threshold lives in one documented, versioned config, never scattered as magic numbers.
- **Data:** versioned migrations from day one; `owner_id` / `org_id` on every row (multi-manager now, multi-org later); KPI-sheet import normalizes weekly rows to months behind a parser seam; GA4 and GSC sit behind a data-source seam with a sheet or fixture fallback so the app runs with no Google account.
- **Risks:** (1) over-trust of AI, mitigated by showing the rule inputs behind every number and labelling the draft as a first draft a human must approve; (2) bad or missing data skewing scores, mitigated by missing-input rescaling and a low-reliability forecast flag; (3) acting on stale data, mitigated by stamping every signal with its date; (4) PII reaching the LLM, mitigated by minimizing and redacting the draft context; (5) forecast misuse, mitigated by always showing the 90% range and an explicit "not enough history yet" state.
- **Test strategy:** engine unit tests (golden master plus edge cases: no history, all-missing inputs, drift); integration tests for the import and data-source seams; Playwright e2e for the core journeys (login, portfolio, client action, draft; onboarding, new client appears) with one seeded user per role; `pnpm verify` as the full local gate.
