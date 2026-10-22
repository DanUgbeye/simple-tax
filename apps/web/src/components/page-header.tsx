import type { ReactNode } from "react";

/** PageHeader — breadcrumb caps, title, description, actions (inventory §6). */
export function PageHeader({
  crumbs,
  title,
  description,
  actions,
}: {
  crumbs?: string[];
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="space-y-2">
      {crumbs && crumbs.length > 0 && (
        <p className="text-[11px] font-medium uppercase tracking-widest text-muted-foreground">
          {crumbs.join(" / ")}
        </p>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
