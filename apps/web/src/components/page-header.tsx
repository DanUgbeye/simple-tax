import type { ReactNode } from "react";

/**
 * PageHeader — title + description stacked, actions (year select, primary
 * CTA) on the right. No breadcrumbs (doc §6). On mobile the actions drop to
 * their own row below the title.
 */
export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0 space-y-1">
        <h1 className="text-title font-semibold tracking-tight text-ink">{title}</h1>
        {description && <p className="text-intro text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex w-full items-center gap-2 md:w-auto">{actions}</div>}
    </div>
  );
}
