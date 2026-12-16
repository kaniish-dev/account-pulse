import type { ReactNode } from "react";

export function PageHeader({
  kicker,
  title,
  description,
  right,
}: {
  kicker: string;
  title: string;
  description?: string;
  right?: ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-col gap-4 border-b border-paper-line pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <div className="inline-flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-ink" aria-hidden />
          <span className="kicker">{kicker}</span>
        </div>
        <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.035em] text-ink sm:text-[34px] sm:leading-[1.1]">
          {title}
        </h1>
        {description && <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-ink-faint">{description}</p>}
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </header>
  );
}
