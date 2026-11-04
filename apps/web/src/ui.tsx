import { formatMoney } from "@simple-tax/core";
import type { ReactNode } from "react";
import { useCurrency } from "@/lib/profile-context";
import { Link } from "@tanstack/react-router";

export function Money({ kobo, className = "" }: { kobo: number; className?: string }) {
  return <span className={`tabular-nums ${className}`}>{formatMoney(kobo, useCurrency())}</span>;
}

export function Card({ title, children, right }: { title?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="rounded-lg border border-neutral-200 bg-white p-5">
      {(title || right) && (
        <div className="mb-4 flex items-center justify-between gap-4">
          {title && <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">{title}</h2>}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-neutral-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-neutral-500">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500";

export const buttonClass =
  "rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50";

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-8 text-center text-sm text-neutral-500">{children}</p>;
}

/** Year switcher shared by every page that scopes to a tax year. */
export function YearPicker({ years, current }: { years: number[]; current: number }) {
  return (
    <div className="flex gap-2">
      {years.map((y) => (
        <Link
          key={y}
          to="."
          search={{ year: y }}
          className={`rounded-md px-3 py-1.5 text-sm ${
            y === current
              ? "bg-neutral-900 text-white"
              : "border border-neutral-200 bg-white text-neutral-600"
          }`}
        >
          {y}
        </Link>
      ))}
    </div>
  );
}
