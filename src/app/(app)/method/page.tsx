import { PageHeader } from "@/components/PageHeader";

function RuleItem({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex gap-2.5 text-sm leading-relaxed text-ink-muted">
      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-ink-faint" />
      <span>{children}</span>
    </li>
  );
}

export default function MethodPage() {
  return (
    <div className="animate-fade-in">
      <PageHeader
        kicker="Method"
        title="How every number works"
        description="Plain rules, zero black boxes. Built for delivery-led accountability, not tracked hours."
      />

      <div className="grid gap-5 md:grid-cols-2">
        <div className="card p-6">
          <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-faint">01 · Demand forecasting</div>
          <h2 className="mt-1 text-base font-bold tracking-tight">6-month organic forecast</h2>
          <p className="mt-1 text-xs text-ink-faint">Seasonal Holt-Winters over 24 monthly Google Search Console points.</p>
          <ul className="mt-4 space-y-2.5">
            <RuleItem>Three simple states per client: baseline clicks, monthly growth slope, and calendar-month seasonality.</RuleItem>
            <RuleItem>Seasonal index comes from comparing the same calendar month across Year 1 and Year 2.</RuleItem>
            <RuleItem><strong>Prediction bands</strong> (90%) widen naturally with historical residual spread.</RuleItem>
            <RuleItem><strong>Reliability gate</strong> checks rolling errors on the last 6 months; high MAPE flags wide-band forecasts to watch.</RuleItem>
          </ul>
        </div>

        <div className="card p-6">
          <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-faint">02 · Client health</div>
          <h2 className="mt-1 text-base font-bold tracking-tight">0–100 health score</h2>
          <p className="mt-1 text-xs text-ink-faint">Two equal halves, capped at green / amber / red.</p>
          <ul className="mt-4 space-y-2.5">
            <RuleItem><strong>Search performance (50%)</strong>: clicks vs monthly target and month-over-month momentum.</RuleItem>
            <RuleItem><strong>Scope delivery (50%)</strong>: deliverables completed vs Scope Master plan across buckets, and zero unlogged out-of-scope churn.</RuleItem>
            <RuleItem><strong>Healthy (≥ 70)</strong>, <strong>Watch (45–69)</strong>, <strong>At risk (&lt; 45)</strong> — one primary action per client based on the score.</RuleItem>
          </ul>
        </div>

        <div className="card p-6">
          <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-faint">03 · Upsell &amp; Cross-Sell engine</div>
          <h2 className="mt-1 text-base font-bold tracking-tight">Performance + competitor gap triggers</h2>
          <p className="mt-1 text-xs text-ink-faint">Actionable expansion plans combining current gaps, search momentum, and direct competitor benchmarks.</p>
          <ul className="mt-4 space-y-2.5">
            <RuleItem><strong>Upsell</strong> expands an existing contracted channel (e.g., increasing blog velocity or tier) when delivery is on/above scope and traffic momentum supports scale.</RuleItem>
            <RuleItem><strong>Cross-sell</strong> recommends uncontracted capabilities (GEO/AI SEO, Reddit, CRO, Digital PR, ASO, GBP) backed by current gap, search triggers, and competitor benchmarks.</RuleItem>
            <RuleItem>Each card spells out <strong>Current State</strong>, <strong>Recommended Plan</strong>, <strong>Performance Trigger</strong>, and <strong>Competitor Gap Signals</strong> (DR, traffic, referring domains).</RuleItem>
            <RuleItem><strong>Red clients are held automatically</strong> until core search performance and scope delivery stabilize.</RuleItem>
          </ul>
        </div>

        <div className="card p-6">
          <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-ink-faint">04 · Workload &amp; profitability</div>
          <h2 className="mt-1 text-base font-bold tracking-tight">Measured by scope delivered, not hours</h2>
          <p className="mt-1 text-xs text-ink-faint">Workload, over-delivery, under-delivery, and unit yield across Scope Master deliverables.</p>
          <ul className="mt-4 space-y-2.5">
            <RuleItem><strong>Delivery ratio</strong> compares Scope Master completed deliverables against planned monthly scope (zero tracked hours).</RuleItem>
            <RuleItem><strong>Over-delivered (&gt; 110%)</strong> flags accounts compressing Rev / Delivered Unit — ready for paid tier conversion or scope reset.</RuleItem>
            <RuleItem><strong>Under-delivered (&lt; 75%)</strong> surfaces lagging execution early so delivery leads intervene before retention risk.</RuleItem>
            <RuleItem>Repeated out-of-scope requests trigger formal expansion proposals rather than informal unbilled execution.</RuleItem>
          </ul>
        </div>
      </div>
    </div>
  );
}
