import type { ReactNode } from "react";
import { AppIcon } from "./app-icon";

/**
 * Shared page states from the component inventory (docs/flows-and-ui.md §6):
 * EmptyState, ErrorState and the FootnoteNote strip.
 */
export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="space-y-2 rounded-lg border border-rule bg-wash p-6">
      <p className="font-semibold text-ink">{title}</p>
      <p className="text-sm text-muted-foreground">{body}</p>
      {action}
    </div>
  );
}

export function ErrorState({
  title = "Couldn't load records",
  body = "Check your local connection, then try again.",
  onRetry,
}: {
  title?: string;
  body?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="space-y-2 rounded-lg border border-rule bg-wash p-6">
      <p className="font-semibold text-ink">{title}</p>
      <p className="text-sm text-muted-foreground">{body}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-action hover:underline"
        >
          <AppIcon name="refresh-cw" />
          Retry
        </button>
      )}
    </div>
  );
}

export function FootnoteNote({ lead, children }: { lead: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg bg-wash px-5 py-3.5 text-[13px]">
      <span className="font-semibold text-ink">{lead}</span>
      <span className="text-muted-foreground">{children}</span>
    </div>
  );
}
