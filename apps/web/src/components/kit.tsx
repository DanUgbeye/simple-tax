import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { DropdownMenu } from "radix-ui";
import { moneyParts, formatMoney } from "@simple-tax/core";
import { cn } from "@/lib/utils";
import { AppIcon } from "./app-icon";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCurrency } from "@/lib/profile-context";

/*
 * Screen kit — the building blocks the board repeats on every records screen
 * (rows 03–09). Sizes and copy follow simple-tax-ui.pen.
 */

// ---- money -----------------------------------------------------------------

export function useMoney() {
  const currency = useCurrency();
  return (kobo: number) => formatMoney(kobo, currency);
}

/** Currency symbol for field labels, e.g. "Gross amount (₦)". */
export function useCurrencySymbol() {
  return moneyParts(0, useCurrency()).symbol;
}

/** Two-tier figure: symbol and decimals small + secondary, digits large. */
export function Figure({
  kobo,
  size = "lg",
  tone = "ink",
}: {
  kobo: number;
  size?: "lg" | "md" | "sm";
  tone?: "ink" | "action";
}) {
  const { symbol, whole, fraction, negative } = moneyParts(kobo, useCurrency());
  const big = { lg: "text-[32px] lg:text-[44px] tracking-[-1px]", md: "text-[28px] tracking-[-1px]", sm: "text-body tracking-[-0.3px]" }[size];
  const small = size === "lg" ? "text-body pb-[5px]" : size === "md" ? "text-caption pb-[5px]" : "text-caption pb-[2px]";
  return (
    <span className="flex items-end gap-[3px] font-semibold tabular-nums">
      <span className={cn(small, "text-muted-foreground")}>
        {negative && "−"}
        {symbol}
      </span>
      <span className={cn(big, "leading-none", tone === "action" ? "text-action" : "text-ink")}>{whole}</span>
      <span className={cn(small, "font-medium text-muted-foreground")}>{fraction}</span>
    </span>
  );
}

// ---- page header + year ----------------------------------------------------

/** Year select (board "Year Select"): changes ?year= on the current route. */
export function YearSelect({ years, current }: { years: number[]; current: number }) {
  const navigate = useNavigate();
  const options = years.includes(current) ? years : [current, ...years];
  return (
    <Select
      value={String(current)}
      onValueChange={(v) => navigate({ to: ".", search: (prev: Record<string, unknown>) => ({ ...prev, year: Number(v) }) })}
    >
      <SelectTrigger aria-label="Tax year" className="h-control min-w-[88px] gap-2.5 border-rule bg-paper px-3.5 font-medium text-ink shadow-none">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((y) => (
          <SelectItem key={y} value={String(y)}>
            {y}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// ---- summary band ----------------------------------------------------------

export type Metric = { label: string; kobo: number; hint?: string; tone?: "ink" | "action" };

/**
 * SummaryBand — three metrics on a wash card with vertical rules. On mobile
 * the first metric leads and the other two split below a rule.
 */
export function SummaryBand({ metrics }: { metrics: Metric[] }) {
  const [lead, ...rest] = metrics;
  return (
    <>
      <div className="hidden rounded-card bg-wash px-5 py-4 md:flex lg:px-6 lg:py-[18px]">
        {metrics.map((m, i) => (
          <div key={m.label} className={cn("flex min-w-0 flex-1 items-center", i > 0 && "border-l border-rule")}>
            <div className={cn("min-w-0 space-y-1.5", i > 0 && "px-4 lg:px-6")}>
              <p className="label-mono">{m.label}</p>
              <Figure kobo={m.kobo} tone={m.tone} />
              {m.hint && <p className="text-caption text-muted-foreground lg:text-body">{m.hint}</p>}
            </div>
          </div>
        ))}
      </div>
      {lead && (
        <div className="space-y-3 rounded-card bg-wash p-4 md:hidden">
          <div className="space-y-1.5">
            <p className="label-mono">{lead.label}</p>
            <Figure kobo={lead.kobo} size="md" tone={lead.tone} />
          </div>
          {rest.length > 0 && (
            <>
              <div className="h-px bg-rule" />
              <div className="flex justify-between gap-4">
                {rest.map((m, i) => (
                  <div key={m.label} className={cn("space-y-0.5", i === rest.length - 1 && rest.length > 1 && "flex flex-col items-end")}>
                    <p className="label-mono">{m.label}</p>
                    <Figure kobo={m.kobo} size="sm" tone={m.tone} />
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}

// ---- bordered table --------------------------------------------------------

/**
 * Bordered table v2: 1px rule container, radius 8, [8,0] padding, rows
 * inset 16px with 12px column gaps. `columns` is a CSS grid template shared
 * by the head and every row, so header widths always match.
 */
export function BorderedTable({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-card border border-rule py-2", className)}>{children}</div>;
}

/**
 * One breakpoint's view of a table. Records screens render a desktop
 * (≥1024), tablet (768–1023) and mobile (<768) section inside one
 * BorderedTable, so first/last-row rules work per section.
 */
export function TableSection({ show, children }: { show: "desktop" | "tablet" | "mobile" | "wide"; children: ReactNode }) {
  const cls = { desktop: "hidden lg:block", tablet: "hidden md:block lg:hidden", wide: "hidden md:block", mobile: "md:hidden" }[show];
  return <div className={cls}>{children}</div>;
}

export function TableHead({ columns, labels }: { columns: string; labels: ReactNode[] }) {
  return (
    <div className="grid gap-3 border-b border-rule px-4 pt-2 pb-3" style={{ gridTemplateColumns: columns }}>
      {labels.map((l, i) => (
        <span key={i} className="label-mono truncate">
          {l}
        </span>
      ))}
    </div>
  );
}

/** Desktop/tablet row; the last row in a section has no bottom rule. */
export function TableRow({ columns, children, className }: { columns: string; children: ReactNode; className?: string }) {
  return (
    <div
      className={cn("grid items-center gap-3 border-b border-rule px-4 py-3 text-control text-ink last:border-b-0", className)}
      style={{ gridTemplateColumns: columns }}
    >
      {children}
    </div>
  );
}

/** Mobile card row. */
export function MobileRow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex flex-col gap-3 border-b border-rule px-4 py-3 last:border-b-0", className)}>{children}</div>;
}

export function TableTitle({ title, count, note }: { title: string; count: number; note?: string }) {
  return (
    <div className="flex items-end justify-between gap-3">
      <p className="flex items-end gap-2 text-body font-semibold text-ink md:text-control">
        {title}
        <span className="hidden font-normal text-muted-foreground md:inline">/ {count}</span>
      </p>
      <p className="text-caption text-muted-foreground">
        <span className="md:hidden">
          {count} record{count === 1 ? "" : "s"}
        </span>
        {note && <span className="hidden md:inline">{note}</span>}
      </p>
    </div>
  );
}

/** Inline row action: icon + caption-size label. */
export function RowAction({
  icon,
  children,
  tone = "action",
  onClick,
  label,
}: {
  icon: string;
  children: ReactNode;
  tone?: "action" | "danger" | "muted";
  onClick?: () => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-sm text-caption font-medium hover:underline",
        tone === "action" && "text-action",
        tone === "danger" && "text-danger",
        tone === "muted" && "font-normal text-muted-foreground",
      )}
    >
      <AppIcon name={icon} className="size-3.5" />
      {children}
    </button>
  );
}

// ---- notes & empty ---------------------------------------------------------

export function Footnote({ lead, children }: { lead: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-card bg-wash px-3.5 py-2.5 text-caption">
      <span className="font-semibold text-ink">{lead}</span>
      <span className="text-muted-foreground">{children}</span>
    </div>
  );
}

export function WarningBanner({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2.5 rounded-card bg-warning-tint px-3.5 py-2.5 text-caption font-medium text-warning md:text-body">
      <AppIcon name="triangle-alert" />
      <span className="min-w-0 flex-1">{children}</span>
      {action}
    </div>
  );
}

/** Empty · Contextual guidance (board UQb0j). */
export function EmptyState({
  icon = "receipt",
  title,
  body,
  action,
  secondary,
}: {
  icon?: string;
  title: string;
  body: string;
  action?: ReactNode;
  secondary?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-card bg-wash px-6 py-12 text-center">
      <AppIcon name={icon} className="size-8 text-muted-foreground" />
      <p className="text-intro font-semibold text-ink">{title}</p>
      <p className="max-w-md text-body text-muted-foreground">{body}</p>
      {(action || secondary) && (
        <div className="flex flex-col items-center gap-2">
          {action}
          {secondary}
        </div>
      )}
    </div>
  );
}

// ---- forms -----------------------------------------------------------------

export function FormField({
  label,
  required,
  optional,
  hint,
  error,
  children,
}: {
  label: string;
  required?: boolean;
  optional?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label data-field={label} className="flex flex-col gap-[5px]">
      <span className="text-caption font-medium text-ink">
        {label}
        {required && " *"}
        {optional && " · Optional"}
      </span>
      {children}
      {error ? (
        <span className="text-caption text-danger">{error}</span>
      ) : (
        hint && <span className="text-caption text-muted-foreground">{hint}</span>
      )}
    </label>
  );
}

/** Uploaded / attached file row (board "File …" rows). */
export function FileRow({
  name,
  meta,
  kind,
  actions,
}: {
  name: string;
  meta: string;
  kind: "pdf" | "image";
  actions?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-2.5 border-b border-rule py-2.5">
      <AppIcon name={kind === "pdf" ? "file-text" : "image"} className="text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-body font-medium text-ink">{name}</p>
        <p className="text-caption text-muted-foreground">{meta}</p>
      </div>
      {actions}
    </div>
  );
}

export function formatBytes(n: number) {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export const fileKind = (name: string, type?: string): "pdf" | "image" =>
  type === "application/pdf" || name.toLowerCase().endsWith(".pdf") ? "pdf" : "image";

// ---- dialogs ---------------------------------------------------------------

/** Modal shell: title (+ subtitle), close button, body, footer actions. */
export function FormDialog({
  open,
  onOpenChange,
  title,
  subtitle,
  width = 420,
  autoFocusName,
  children,
  footer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  width?: number;
  /** Focus this field (by `name`) instead of the first one, e.g. to resolve a missing amount. */
  autoFocusName?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { invalid, onInvalidCapture, reset } = useValidationSummary();
  useEffect(() => {
    if (!open) reset();
  }, [open, reset]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        onInvalidCapture={onInvalidCapture}
        onSubmitCapture={reset}
        onOpenAutoFocus={(e) => {
          // Start on the first field rather than the close button.
          const root = e.currentTarget as HTMLElement | null;
          const first =
            (autoFocusName ? root?.querySelector<HTMLElement>(`[name="${autoFocusName}"]`) : null) ??
            root?.querySelector<HTMLElement>("input:not([type=hidden]):not(.hidden), [role=combobox]");
          if (first) {
            e.preventDefault();
            first.focus();
            // Resolving a missing amount: typing replaces the 0.
            if (autoFocusName && first instanceof HTMLInputElement) first.select();
          }
        }}
        className="max-h-[calc(100dvh-2rem)] gap-3 overflow-y-auto rounded-card border-rule p-5 shadow-none sm:max-w-none"
        style={{ width: `min(${width}px, calc(100% - 2rem))` }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-0.5 pt-2">
            <DialogTitle className="text-intro font-semibold text-ink">{title}</DialogTitle>
            {subtitle ? (
              <DialogDescription className="text-caption text-muted-foreground">{subtitle}</DialogDescription>
            ) : (
              <DialogDescription className="sr-only">{title}</DialogDescription>
            )}
          </div>
          <DialogClose className="-mr-2 flex size-10 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-wash">
            <AppIcon name="x" />
            <span className="sr-only">Close</span>
          </DialogClose>
        </div>
        {invalid.length > 0 && (
          <div role="alert" className="flex gap-2 rounded-md bg-danger-tint px-3 py-2 text-caption text-danger">
            <AppIcon name="circle-alert" className="mt-px size-3.5" />
            <span>
              {invalid.length === 1 ? "Check this field" : `Check ${invalid.length} fields`}: {invalid.join(", ")}.
            </span>
          </div>
        )}
        {children}
        {footer && <div className="pt-2">{footer}</div>}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Validation summary for long forms: the browser fires `invalid` on each
 * field that fails its native checks before refusing to submit. Those are
 * gathered into one list, and the first is scrolled into view (a hidden
 * select can't take focus, so the browser alone may not show it).
 */
function useValidationSummary() {
  const [invalid, setInvalid] = useState<string[]>([]);
  const batch = useRef<string[] | null>(null);
  const reset = useRef(() => setInvalid([])).current;
  const onInvalidCapture = (e: FormEvent) => {
    const el = e.target as HTMLElement;
    const name = el.closest<HTMLElement>("[data-field]")?.dataset.field ?? el.getAttribute("aria-label") ?? el.getAttribute("name") ?? "A field";
    if (!batch.current) {
      batch.current = [];
      el.closest<HTMLElement>("[data-field]")?.scrollIntoView({ block: "center", behavior: "smooth" });
      // One task, not a microtask: microtasks run between the browser's invalid events.
      setTimeout(() => {
        setInvalid([...new Set(batch.current)]);
        batch.current = null;
      }, 0);
    }
    batch.current.push(name);
  };
  return { invalid, onInvalidCapture, reset };
}

/** Flow 12: a record saved without an amount. Opens its edit dialog on the amount field. */
export function MissingAmountChip({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-6 w-fit items-center gap-1.5 rounded-md bg-warning-tint px-2 text-caption font-medium text-warning hover:underline"
    >
      <AppIcon name="circle-alert" className="size-3.5" />
      Add amount
    </button>
  );
}

/** Footer row: optional Delete on the left, Cancel + primary on the right. */
export function DialogActions({
  submitLabel,
  submitIcon = "check",
  busy,
  onCancel,
  onDelete,
  form,
}: {
  submitLabel: string;
  submitIcon?: string;
  busy?: boolean;
  onCancel: () => void;
  onDelete?: () => void;
  form?: string;
}) {
  return (
    <div className={cn("flex items-center gap-2", onDelete ? "justify-between" : "justify-end")}>
      {onDelete && (
        <Button type="button" variant="ghost" className="px-3 text-danger hover:bg-danger-tint hover:text-danger" onClick={onDelete}>
          <AppIcon name="trash-2" className="size-[15px]" />
          Delete
        </Button>
      )}
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" className="px-3" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" form={form} disabled={busy} className="px-3.5">
          <AppIcon name={submitIcon} />
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}

/** Delete confirm (board "Delete … confirm"): names the record and the consequences. */
export function ConfirmDelete({
  open,
  onOpenChange,
  title,
  body,
  onConfirm,
  confirmLabel = "Delete",
  tone = "danger",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  body: ReactNode;
  onConfirm: () => Promise<void> | void;
  confirmLabel?: string;
  /** "neutral" for confirms that change rather than destroy (archive, restore). */
  tone?: "danger" | "neutral";
}) {
  const [busy, setBusy] = useState(false);
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="gap-3 rounded-card border-rule p-5 shadow-none sm:max-w-[400px]">
        <AlertDialogTitle className="text-body font-semibold text-ink">{title}</AlertDialogTitle>
        <AlertDialogDescription className="text-body text-muted-foreground">{body}</AlertDialogDescription>
        <div className="flex justify-end gap-2 pt-2">
          <AlertDialogCancel className="h-control px-3 text-control">Cancel</AlertDialogCancel>
          <Button
            variant={tone === "danger" ? "destructive" : "default"}
            disabled={busy}
            className="px-3.5"
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
                onOpenChange(false);
              } finally {
                setBusy(false);
              }
            }}
          >
            <AppIcon name={tone === "danger" ? "trash-2" : "check"} />
            {confirmLabel}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// ---- list controls ---------------------------------------------------------

export function SearchField({ label, placeholder, value, onChange }: { label: string; placeholder: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1.5">
      <span className="text-caption font-medium text-ink">{label}</span>
      <span className="relative">
        <AppIcon name="search" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="h-control w-full rounded-md border border-rule bg-paper pr-3 pl-9 text-base text-ink outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-control"
        />
      </span>
    </label>
  );
}

export function Pagination({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between gap-2">
      <Button variant="outline" className="w-24" disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </Button>
      <span className="text-body text-muted-foreground">
        Page {page} of {pages}
      </span>
      <Button variant="outline" className="w-24" disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Next
      </Button>
    </div>
  );
}

export type ActionItem = { label: string; icon: string; onClick: () => void; tone?: "danger" };

/**
 * Contextual record actions: a menu anchored under its trigger (the row's
 * "More" button or a detail page's "…" button). Destructive items sit last,
 * after a rule. Items open their dialogs after the menu has closed.
 */
export function ActionsMenu({
  title,
  subtitle,
  actions,
  children,
}: {
  title?: string;
  subtitle?: string;
  actions: ActionItem[];
  /** The trigger button. */
  children: ReactNode;
}) {
  const safe = actions.filter((a) => a.tone !== "danger");
  const danger = actions.filter((a) => a.tone === "danger");
  const item = (a: ActionItem) => (
    <DropdownMenu.Item
      key={a.label}
      // Let the menu close and return focus before a dialog takes over.
      onSelect={() => setTimeout(a.onClick, 0)}
      className={cn(
        "flex h-9 cursor-default items-center gap-2.5 rounded-md px-2.5 text-control font-medium outline-none select-none pointer-coarse:h-11",
        "data-[highlighted]:bg-wash data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        a.tone === "danger" ? "text-danger data-[highlighted]:bg-danger-tint" : "text-ink",
      )}
    >
      <AppIcon name={a.icon} className={a.tone === "danger" ? "text-danger" : "text-muted-foreground"} />
      {a.label}
    </DropdownMenu.Item>
  );
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>{children}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          collisionPadding={16}
          className="z-50 min-w-[220px] max-w-[min(320px,calc(100vw-2rem))] rounded-card border border-rule bg-paper p-1 shadow-[0_8px_24px_-8px_rgba(24,27,31,0.18)] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-1 data-[side=top]:slide-in-from-bottom-1"
        >
          {title && (
            <DropdownMenu.Label className="px-2.5 pt-1.5 pb-2">
              <span className="block truncate text-caption font-semibold text-ink">{title}</span>
              {subtitle && <span className="block truncate text-caption text-muted-foreground">{subtitle}</span>}
            </DropdownMenu.Label>
          )}
          {title && <DropdownMenu.Separator className="mx-1 mb-1 h-px bg-rule" />}
          {safe.map(item)}
          {danger.length > 0 && safe.length > 0 && <DropdownMenu.Separator className="mx-1 my-1 h-px bg-rule" />}
          {danger.map(item)}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Select field used inside filter and form dialogs (40px, 44px on touch). */
export function SelectField({
  label,
  value,
  onValueChange,
  options,
  name,
  required,
  optional,
  placeholder,
  hint,
  error,
}: {
  label: string;
  value?: string;
  onValueChange?: (v: string) => void;
  options: { value: string; label: string }[];
  name?: string;
  required?: boolean;
  optional?: boolean;
  placeholder?: string;
  hint?: string;
  error?: string;
}) {
  return (
    <div data-field={label} className="flex flex-col gap-1.5">
      <span className="text-caption font-medium text-ink">
        {label}
        {required && " *"}
        {optional && " · Optional"}
      </span>
      <Select value={value || undefined} onValueChange={onValueChange} name={name} required={required}>
        <SelectTrigger aria-label={label} aria-invalid={error ? true : undefined} className="w-full border-rule bg-paper font-medium text-ink shadow-none">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error ? (
        <span className="text-caption text-danger">{error}</span>
      ) : (
        hint && <span className="text-caption text-muted-foreground">{hint}</span>
      )}
    </div>
  );
}

/** Inline amount in the profile's currency. */
export function Money({ kobo, className }: { kobo: number; className?: string }) {
  return <span className={cn("tabular-nums", className)}>{useMoney()(kobo)}</span>;
}
