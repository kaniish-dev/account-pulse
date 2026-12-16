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
    <header className="mb-6 flex flex-col gap-3.5 border-b border-paper-line pb-5 sm:mb-8 sm:flex-row sm:items-end sm:justify-between sm:gap-4 sm:pb-6">
      <div className="min-w-0">
        <div className="inline-flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-ink" aria-hidden />
          <span className="kicker">{kicker}</span>
        </div>
        <h1 className="mt-2 text-2xl font-extrabold tracking-[-0.035em] text-ink sm:text-3xl lg:text-[34px] lg:leading-[1.1]">
          {title}
        </h1>
        {description && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-faint sm:mt-2.5">{description}</p>}
      </div>
      {right && <div className="flex flex-wrap gap-2 sm:shrink-0">{right}</div>}
    </header>
  );
}
