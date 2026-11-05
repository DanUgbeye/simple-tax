import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { AppIcon } from "./app-icon";

/* Record detail pages (board "… details · responsive variants"). */

export const CURRENCY_NAMES: Record<string, string> = { NGN: "Nigerian Naira", USD: "US Dollar", GBP: "British Pound", EUR: "Euro" };

export function DetailCard({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-card border border-rule p-5">
      {(title || action) && (
        <div className="flex items-center gap-3">
          {title && <h2 className="flex-1 text-intro font-semibold text-ink">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** Record · Breakdown row (board F1ffJ). */
export function Breakdown({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center gap-4 border-b border-rule py-3 text-body last:border-b-0">
      <span className="flex-1 text-muted-foreground">{label}</span>
      <span className="font-medium text-ink tabular-nums">{value}</span>
    </div>
  );
}

export function InfoList({ items }: { items: [string, string][] }) {
  return (
    <>
      {items.map(([k, v]) => (
        <div key={k} className="space-y-1 py-2">
          <p className="text-caption text-muted-foreground">{k}</p>
          <p className="text-body font-medium text-ink">{v}</p>
        </div>
      ))}
    </>
  );
}

export function BackLink({ to, label, year }: { to: "/income" | "/expenses" | "/salary" | "/reliefs"; label: string; year: number }) {
  return (
    <Link to={to} search={{ year }} className="flex h-8 items-center gap-2 text-control text-muted-foreground hover:text-ink md:h-10">
      <AppIcon name="arrow-left" />
      <span className="flex-1">{label}</span>
      <span className="rounded-md bg-wash px-3 py-1 text-caption font-medium">{year}</span>
    </Link>
  );
}

/** Back to the income source a payout or payslip belongs to. */
export function SourceBackLink({ sourceId, label, year }: { sourceId: number; label: string; year: number }) {
  return (
    <Link to="/sources/$id" params={{ id: String(sourceId) }} search={{ year }} className="flex h-8 items-center gap-2 text-control text-muted-foreground hover:text-ink md:h-10">
      <AppIcon name="arrow-left" />
      <span className="flex-1">{label}</span>
      <span className="rounded-md bg-wash px-3 py-1 text-caption font-medium">{year}</span>
    </Link>
  );
}

/** Hero figure inside the first detail card. */
export function DetailFigure({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <>
      <p className="text-caption font-medium text-muted-foreground">{label}</p>
      <p className="text-[32px] leading-none font-semibold tracking-[-0.5px] text-ink tabular-nums lg:text-[44px]">{value}</p>
      <p className="text-caption text-muted-foreground">{note}</p>
    </>
  );
}

/** Mobile: primary action pinned above the safe area. */
export function MobileActionBar({ children }: { children: ReactNode }) {
  return <div className="fixed inset-x-0 bottom-0 border-t border-rule bg-paper px-4 pt-3 pb-5 md:hidden">{children}</div>;
}
