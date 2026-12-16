export default function AppLoading() {
  return (
    <div className="animate-fade-in space-y-6">
      <div className="border-b border-paper-line pb-5">
        <div className="h-3 w-32 animate-pulse rounded bg-paper-muted" />
        <div className="mt-3 h-8 w-64 animate-pulse rounded-lg bg-paper-muted" />
        <div className="mt-2.5 h-4 w-80 max-w-full animate-pulse rounded bg-paper-muted/70" />
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-2xl border border-paper-border bg-white p-5">
            <div className="h-3 w-20 animate-pulse rounded bg-paper-muted" />
            <div className="mt-3 h-7 w-24 animate-pulse rounded bg-paper-muted" />
            <div className="mt-2 h-3 w-28 animate-pulse rounded bg-paper-muted/60" />
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-paper-border bg-white p-5">
        <div className="h-5 w-48 animate-pulse rounded bg-paper-muted" />
        <div className="mt-4 space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-12 w-full animate-pulse rounded-xl bg-paper-soft" />
          ))}
        </div>
      </div>
    </div>
  );
}
