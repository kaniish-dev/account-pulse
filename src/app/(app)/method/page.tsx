import { PageHeader } from "@/components/PageHeader";
import { Calculator, Sparkles } from "lucide-react";

function Rule({ children }: { children: React.ReactNode }) {
  return <li className="flex gap-2.5 text-sm leading-relaxed"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-ink-muted" /><span>{children}</span></li>;
}

function Card({ title, kicker, children }: { title: string; kicker?: string; children: React.ReactNode }) {
  return (
    <div className="card card-pad">
      {kicker && <div className="kicker">{kicker}</div>}
      <h3 className="mt-1 text-base font-semibold tracking-tight">{title}</h3>
      <ul className="mt-3 space-y-2">{children}</ul>
    </div>
  );
}

export default function MethodPage() {
  return (
    <div className="animate-fade-in">
      <PageHeader
        kicker="Method"
        title="Every number comes from a rule"
        description="These are starting values, to be tested on real client history. The maths is deterministic; the AI only writes the drafts. Use AI for judgment — use rules for everything else."
      />

      {/* Rules vs AI */}
      <div className="mb-7 grid gap-4 md:grid-cols-2">
        <div className="card card-pad">
          <div className="flex items-center gap-2"><Calculator size={16} /><h3 className="text-sm font-semibold">Rules do the maths</h3></div>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            Health scores, forecasts, drift detection, expected value, acceptance probability, workload and ranking are
            fixed formulas. Same input, same answer, every time — fast, cheap and auditable.
          </p>
        </div>
        <div className="card card-pad border-ink bg-ink text-white shadow-tactile-sm">
          <div className="flex items-center gap-2"><Sparkles size={16} /><h3 className="text-base font-bold tracking-[-0.02em]">AI only judges</h3></div>
          <p className="mt-2 text-sm leading-relaxed text-white/70">
            The one AI step is writing the four drafts. Rules feed it clean, structured facts and check its output
            (length, no invented numbers) before anything reaches a client. It never touches a calculation.
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card kicker="Challenge 1.3" title="Forecasting">
          <Rule>Three simple models forecast next month&apos;s clicks: last month&apos;s value, the recent three-month trend, and the same month last year scaled by year-on-year growth.</Rule>
          <Rule><strong>Self-correction:</strong> each model&apos;s weight is proportional to <code className="font-mono text-xs">1 / its mean absolute error over the last 3 checked months</code>.</Rule>
          <Rule><strong>Error:</strong> <code className="font-mono text-xs">actual − predicted</code>. Accuracy is reported as WAPE, <code className="font-mono text-xs">Σ|errors| / Σ actuals</code>. Bias is <code className="font-mono text-xs">Σ errors / Σ actuals</code> over six months.</Rule>
          <Rule><strong>Drift:</strong> flagged when WAPE over the last 3 months is more than twice the earlier baseline and above 10%.</Rule>
          <Rule><strong>After drift:</strong> older errors are discarded, the fastest-adapting model takes full weight until two post-drift errors exist, and the range is rebuilt from post-drift errors only.</Rule>
          <Rule><strong>Range:</strong> forecast ± 1.645 × the root-mean-square of the last six errors (a 90% range). Marked unreliable when fewer than 4 of the last 6 actuals fell inside it, or for three months after drift.</Rule>
          <Rule><strong>Kept only when earned:</strong> the correction is compared with a plain equal-weight average; whichever had the lower error over six months is the one in use.</Rule>
        </Card>

        <Card title="Client health">
          <Rule>Weighted score out of 100: performance 30%, relationship 25%, delivery 20%, communication 15%, commercial 10%. Green is 75+, amber 55–74, red below 55.</Rule>
          <Rule>Performance is clicks against target over three months (60% of target or less scores 0), minus 10 if the whole forecast range sits below next month&apos;s target.</Rule>
          <Rule>Delivery is delivered vs contracted across the services a client buys.</Rule>
          <Rule>A missing input is flagged and left out, and the other weights are rescaled. It is never scored as zero.</Rule>
        </Card>

        <Card kicker="Challenge 2.3" title="Usage gaps and ranking">
          <Rule><code className="font-mono text-xs">Adoption gap = expected − contracted</code>. <code className="font-mono text-xs">Delivery gap = contracted − delivered</code>. The two are kept apart so under-delivery is never pitched as an upsell.</Rule>
          <Rule><code className="font-mono text-xs">Expected value = gap × monthly price × acceptance probability</code>.</Rule>
          <Rule>Acceptance starts at 15% and adds: green health +20, amber +5; strong evidence +20, moderate +10; asked 3+ times +25, once or twice +10; already buys it +10. Capped 5–85%.</Rule>
          <Rule>Red clients and services with a delivery gap are blocked. Amber clients are held until value is shown. Eligible pitches are taken in order of expected value per pitch hour, one per client, until the account manager&apos;s free hours run out.</Rule>
        </Card>

        <Card title="Workload">
          <Rule>A request is in scope when the client already buys that service. Early alert at 80% of planned hours.</Rule>
          <Rule>Over plan above 100%, or when the same out-of-scope request has come in three or more times — the strongest upsell signal.</Rule>
        </Card>
      </div>

      <div className="mt-6 card card-pad">
        <h3 className="text-base font-semibold tracking-tight">What this prototype does not do yet</h3>
        <ul className="mt-3 space-y-2">
          <Rule>It runs on a built-in sample dataset. Live connections to Search Console, GA4, Ahrefs and task trackers are the next rung (Connect → Automate).</Rule>
          <Rule>Drafts are filled from templates. With a model API key set, a language model writes them from the same facts, with the same rule checks on the output.</Rule>
          <Rule>Acceptance probabilities are rule-based estimates, since there is no pitch history to learn from yet. Phase 5 learns the weights from recorded outcomes.</Rule>
          <Rule>Delivery-team capacity and true profitability are not modelled. Hours are AI-suggested estimates corrected by the account manager.</Rule>
          <Rule>Auth runs in dev mode and data in memory until Firebase and Supabase keys are supplied — then login and a shared single source of truth go live with no rebuild.</Rule>
        </ul>
      </div>
    </div>
  );
}
