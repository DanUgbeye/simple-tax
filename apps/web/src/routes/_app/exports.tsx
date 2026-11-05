import { useEffect, useMemo, useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import type { ExportRecord, IncomeSource, YearSummary } from "@simple-tax/core";
import { toast } from "sonner";
import { api, exportFileUrl } from "@/api";
import { AppIcon } from "@/components/app-icon";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  BorderedTable,
  ConfirmDelete,
  EmptyState,
  Footnote,
  FormDialog,
  MobileRow,
  Pagination,
  RowAction,
  SearchField,
  TableHead,
  TableRow,
  TableSection,
  YearSelect,
  formatBytes,
  useMoney,
} from "@/components/kit";
import { errorMessage, localDateTime } from "@/lib/format";
import { paginate } from "@/lib/records";
import { useProfile } from "@/lib/profile-context";
import { resolveYear } from "@/lib/year";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/exports")({
  validateSearch: (search: Record<string, unknown>) => {
    const s: { year?: number } = {};
    if (search.year != null) s.year = Number(search.year);
    return s;
  },
  loaderDeps: ({ search: { year } }) => ({ year }),
  loader: async ({ deps }) => {
    const [{ years }, history, sources] = await Promise.all([api.call("listYears"), api.call("listExports"), api.call("listSources")]);
    return { years, taxYear: resolveYear(deps.year, years), history, sources };
  },
  component: ExportsPage,
});

const COLUMNS = "170px minmax(0,1fr) 90px 64px 130px 170px";
const COLUMNS_MD = "130px minmax(0,1fr) 80px 120px 110px";

const when = localDateTime;
const scope = (e: ExportRecord) => (e.includeReceipts ? "Full report" : "Report without receipts");
type Picked = { years: number[]; includeReceipts: boolean; sourceIds: number[] | null };
const yearsLabel = (e: ExportRecord) => (e.years.length > 3 ? `${e.years[0]}–${e.years.at(-1)}` : e.years.join(", "));

function StatusChip({ e }: { e: ExportRecord }) {
  const map = {
    generating: { icon: "loader-circle", label: "Generating", cls: "border border-rule bg-wash text-muted-foreground", spin: true },
    ready: { icon: "circle-check", label: "Ready", cls: "bg-action-tint text-action", spin: false },
    failed: { icon: "circle-alert", label: "Failed", cls: "bg-danger-tint text-danger", spin: false },
  }[e.status];
  return (
    <span className={cn("inline-flex w-fit items-center gap-1.5 rounded-md px-2.5 py-1 text-caption font-medium", map.cls)} title={e.error ?? undefined}>
      <AppIcon name={map.icon} className={cn("size-[13px]", map.spin && "animate-spin")} />
      {map.label}
    </span>
  );
}

function ExportsPage() {
  const { years, taxYear, history, sources } = Route.useLoaderData();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<Picked | null>(null);
  const sourceNames = (e: ExportRecord) => (e.sourceIds ? e.sourceIds.map((id) => sources.find((x) => x.id === id)?.name ?? "Deleted source").join(", ") : null);
  const [removing, setRemoving] = useState<ExportRecord | null>(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  // While anything is generating, poll until it settles, then tell the user.
  const anyGenerating = history.some((e) => e.status === "generating");
  useEffect(() => {
    if (!anyGenerating) return;
    const t = window.setInterval(() => void router.invalidate(), 1500);
    return () => window.clearInterval(t);
  }, [anyGenerating, router]);
  const [watching, setWatching] = useState<number[]>([]);
  useEffect(() => {
    for (const id of watching) {
      const e = history.find((x) => x.id === id);
      if (!e || e.status === "generating") continue;
      setWatching((w) => w.filter((x) => x !== id));
      if (e.status === "ready") toast.success("Report ready", { description: `${scope(e)} · ${yearsLabel(e)}`, action: { label: "Download", onClick: () => window.open(exportFileUrl(e.id), "_blank") } });
      else toast.error("Export failed", { description: e.error ?? "Try again." });
    }
  }, [history, watching]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return history.filter((e) => !q || `${scope(e)} ${e.years.join(" ")} ${e.status}`.toLowerCase().includes(q));
  }, [history, query]);
  const paged = paginate(visible, page);

  const generate = async ({ years, includeReceipts, sourceIds }: Picked) => {
    try {
      const e = await api.call("createExport", { body: { years, includeReceipts, sourceIds } });
      setWatching((w) => [...w, e.id]);
      setPreview(null);
      await router.invalidate();
      toast("Generating report", { description: `${includeReceipts ? "Full report" : "Report without receipts"} · ${years.join(", ")}` });
    } catch (err) {
      toast.error("Couldn’t start the export", { description: errorMessage(err) });
    }
  };
  /** Stops a report that is still generating; nothing is kept. */
  const cancel = async (e: ExportRecord) => {
    try {
      await api.call("deleteExport", { params: { id: e.id } });
      setWatching((w) => w.filter((x) => x !== e.id));
      await router.invalidate();
      toast("Export cancelled", { description: `${scope(e)} · ${yearsLabel(e)}` });
    } catch (err) {
      toast.error("Couldn’t cancel the export", { description: errorMessage(err) });
    }
  };
  const retry = async (e: ExportRecord) => {
    try {
      await api.call("retryExport", { params: { id: e.id } });
      setWatching((w) => [...w, e.id]);
      await router.invalidate();
    } catch (err) {
      toast.error("Couldn’t retry", { description: errorMessage(err) });
    }
  };

  const exportButton = (
    <Button className="flex-1 md:flex-none" onClick={() => setOpen(true)}>
      <AppIcon name="download" />
      Export report
    </Button>
  );
  const actions = (e: ExportRecord) => (
    <div className="flex items-center justify-end gap-3.5">
      {e.status === "ready" && (
        <a href={exportFileUrl(e.id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-caption font-medium text-action hover:underline">
          <AppIcon name="download" className="size-3.5" />
          Download
        </a>
      )}
      {e.status === "failed" && (
        <RowAction icon="refresh-cw" onClick={() => void retry(e)}>
          Retry
        </RowAction>
      )}
      {e.status === "generating" ? (
        <RowAction icon="x" tone="muted" onClick={() => void cancel(e)} label={`Cancel export from ${when(e.createdAt)}`}>
          Cancel
        </RowAction>
      ) : (
        <RowAction icon="trash-2" tone="danger" onClick={() => setRemoving(e)} label={`Delete export from ${when(e.createdAt)}`}>
          Delete
        </RowAction>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Exports"
        description="Generate tax reports on this device. Every export is kept below."
        actions={
          <>
            <YearSelect years={years} current={taxYear} />
            {exportButton}
          </>
        }
      />

      {history.length === 0 ? (
        <EmptyState
          icon="download"
          title="No exports yet"
          body="Export a year’s income, expenses, reliefs, tax estimate and receipts as a PDF you can keep or share with your accountant."
          action={exportButton}
        />
      ) : (
        <>
          <SearchField
            label="Search reports"
            placeholder="Search by year, scope or status"
            value={query}
            onChange={(v) => {
              setQuery(v);
              setPage(1);
            }}
          />
          <div className="flex items-end justify-between gap-3">
            <p className="flex items-end gap-2">
              <span className="label-mono">Export history</span>
              <span className="text-caption text-muted-foreground">/ {visible.length}</span>
            </p>
            <span className="text-caption text-muted-foreground">Newest first</span>
          </div>
          <BorderedTable>
            <TableSection show="desktop">
              <TableHead columns={COLUMNS} labels={["Date", "Scope", "Years", "Format", "Status", <span className="block text-right">Actions</span>]} />
              {paged.rows.map((e) => (
                <TableRow key={e.id} columns={COLUMNS}>
                  <span className="text-caption text-muted-foreground">{when(e.createdAt)}</span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{scope(e)}</span>
                    <span className="block truncate text-caption text-muted-foreground">
                      {[sourceNames(e), e.status === "generating" ? "Preparing…" : e.sizeBytes ? formatBytes(e.sizeBytes) : "—"].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span>{yearsLabel(e)}</span>
                  <span>PDF</span>
                  <StatusChip e={e} />
                  {actions(e)}
                </TableRow>
              ))}
            </TableSection>
            <TableSection show="tablet">
              <TableHead columns={COLUMNS_MD} labels={["Date", "Scope", "Years", "Status", <span className="block text-right">Actions</span>]} />
              {paged.rows.map((e) => (
                <TableRow key={e.id} columns={COLUMNS_MD}>
                  <span className="text-caption text-muted-foreground">{when(e.createdAt)}</span>
                  <span className="truncate font-medium">{scope(e)}</span>
                  <span>{yearsLabel(e)}</span>
                  <StatusChip e={e} />
                  {actions(e)}
                </TableRow>
              ))}
            </TableSection>
            <TableSection show="mobile">
              {paged.rows.map((e) => (
                <MobileRow key={e.id}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="truncate text-control font-semibold text-ink">
                      {scope(e)} · {yearsLabel(e)}
                    </span>
                    <StatusChip e={e} />
                  </div>
                  <p className="text-caption text-muted-foreground">
                    {when(e.createdAt)} · PDF{e.sizeBytes ? ` · ${formatBytes(e.sizeBytes)}` : ""}
                    {sourceNames(e) ? ` · ${sourceNames(e)}` : ""}
                  </p>
                  {e.status !== "generating" && (
                    <div className="flex gap-2">
                      {e.status === "ready" ? (
                        <Button variant="outline" className="flex-1" asChild>
                          <a href={exportFileUrl(e.id)} target="_blank" rel="noreferrer">
                            <AppIcon name="download" />
                            Download
                          </a>
                        </Button>
                      ) : (
                        <Button variant="outline" className="flex-1" onClick={() => void retry(e)}>
                          <AppIcon name="refresh-cw" />
                          Retry
                        </Button>
                      )}
                      <Button variant="outline" className="text-danger hover:text-danger" onClick={() => setRemoving(e)} aria-label="Delete export">
                        <AppIcon name="trash-2" />
                      </Button>
                    </div>
                  )}
                </MobileRow>
              ))}
            </TableSection>
          </BorderedTable>
          <Pagination page={paged.current} pages={paged.pages} onPage={setPage} />
        </>
      )}
      <Footnote lead="Stays on this device.">Reports never leave this machine. Re-download any export from its history row.</Footnote>

      <ExportDialog
        open={open}
        onOpenChange={setOpen}
        years={years}
        taxYear={taxYear}
        sources={sources.filter((x) => !x.archived)}
        onPreview={(p) => {
          setOpen(false);
          setPreview(p);
        }}
      />
      <PreviewDialog
        value={preview}
        onClose={() => setPreview(null)}
        onEdit={() => {
          setPreview(null);
          setOpen(true);
        }}
        onGenerate={generate}
      />
      <ConfirmDelete
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Delete saved export?"
        body={removing ? `The ${scope(removing).toLowerCase()} for ${yearsLabel(removing)} from ${when(removing.createdAt)} will be deleted from this device. Your records are not affected.` : ""}
        onConfirm={async () => {
          if (!removing) return;
          try {
            await api.call("deleteExport", { params: { id: removing.id } });
            await router.invalidate();
            toast.success("Export deleted");
          } catch (err) {
            toast.error("Couldn’t delete export", { description: errorMessage(err) });
          }
        }}
      />
    </div>
  );
}

function ExportDialog({
  open,
  onOpenChange,
  years,
  taxYear,
  sources,
  onPreview,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  years: number[];
  taxYear: number;
  sources: IncomeSource[];
  onPreview: (p: Picked) => void;
}) {
  const [scope, setScope] = useState<"current" | "selected" | "all">("current");
  const [picked, setPicked] = useState<number[]>([taxYear]);
  const [receipts, setReceipts] = useState(true);
  /** null = every source. */
  const [only, setOnly] = useState<number[] | null>(null);
  const partial = only !== null && only.length < sources.length;
  useEffect(() => {
    if (open) setPicked((p) => (p.length ? p : [taxYear]));
  }, [open, taxYear]);
  const chosen = scope === "current" ? [taxYear] : scope === "all" ? years : picked;

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Export report"
      subtitle="Choose which tax years to include"
      width={400}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" className="px-3" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            className="px-3.5"
            disabled={chosen.length === 0 || (only !== null && only.length === 0)}
            onClick={() => onPreview({ years: [...chosen].sort((a, b) => a - b), includeReceipts: receipts, sourceIds: partial ? only : null })}
          >
            <AppIcon name="eye" />
            Preview report
          </Button>
        </div>
      }
    >
      <p className="text-caption text-muted-foreground">PDF · income, expenses, salary, reliefs and the tax estimate. Generated and stored encrypted on this device.</p>
      <div className="flex flex-col">
        <p className="text-caption font-medium text-ink">Report scope</p>
        <RadioGroup value={scope} onValueChange={(v) => setScope(v as typeof scope)} className="gap-0">
          {[
            ["current", `Current year · ${taxYear}`],
            ["selected", "Selected years"],
            ["all", `All recorded years · ${years.length}`],
          ].map(([v, label]) => (
            <label key={v} className="flex h-10 items-center gap-2.5 text-control text-ink pointer-coarse:h-11">
              <RadioGroupItem value={v!} />
              {label}
            </label>
          ))}
        </RadioGroup>
      </div>
      {scope === "selected" && (
        <div className="flex flex-col gap-1.5">
          <p className="text-caption font-medium text-ink">Years *</p>
          <div className="flex flex-wrap gap-2">
            {years.map((y) => {
              const on = picked.includes(y);
              return (
                <button
                  key={y}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPicked((p) => (on ? p.filter((x) => x !== y) : [...p, y]))}
                  className={cn("flex h-9 items-center gap-1.5 rounded-md border px-3 text-control font-medium pointer-coarse:h-11", on ? "border-action bg-action-tint text-action" : "border-rule text-ink hover:bg-wash")}
                >
                  {on && <AppIcon name="check" className="size-3.5" />}
                  {y}
                </button>
              );
            })}
          </div>
          <p className="text-caption text-muted-foreground">
            {picked.length} of {years.length} selected
          </p>
        </div>
      )}
      {sources.length > 1 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-caption font-medium text-ink">Income sources *</p>
          <div className="flex flex-wrap gap-2">
            {sources.map((x) => {
              const on = only === null || only.includes(x.id);
              return (
                <button
                  key={x.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    const current = only ?? sources.map((y) => y.id);
                    setOnly(on ? current.filter((id) => id !== x.id) : [...current, x.id]);
                  }}
                  className={cn("flex h-9 items-center gap-1.5 rounded-md border px-3 text-control font-medium pointer-coarse:h-11", on ? "border-action bg-action-tint text-action" : "border-rule text-ink hover:bg-wash")}
                >
                  {on && <AppIcon name="check" className="size-3.5" />}
                  {x.name}
                </button>
              );
            })}
          </div>
          <p className="text-caption text-muted-foreground">
            {partial
              ? `${only!.length} of ${sources.length} selected · a partial report lists only these sources, with their share of the total estimated tax computed on all income for each year.`
              : `All ${sources.length} sources`}
          </p>
        </div>
      )}
      <div className="flex flex-col gap-1">
        <label className="flex h-10 items-center gap-2.5 text-control text-ink pointer-coarse:h-11">
          <Checkbox checked={receipts} onCheckedChange={(v) => setReceipts(v === true)} />
          Include receipt appendix
        </label>
        <p className="text-caption text-muted-foreground">Adds every attached receipt and payslip image after the figures.</p>
      </div>
    </FormDialog>
  );
}

/** Board "Export preview": the first page's headline figures before generating. */
function PreviewDialog({
  value,
  onClose,
  onEdit,
  onGenerate,
}: {
  value: Picked | null;
  onClose: () => void;
  onEdit: () => void;
  onGenerate: (p: Picked) => Promise<void>;
}) {
  const profile = useProfile();
  const money = useMoney();
  const [summaries, setSummaries] = useState<YearSummary[] | null>(null);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!value) return;
    setSummaries(null);
    setPage(0);
    void Promise.all(value.years.map((year) => api.call("getSummary", { params: { year } }))).then(setSummaries, () => setSummaries([]));
  }, [value]);
  const s = summaries?.[page];
  const inScope = (id: number) => !value?.sourceIds || value.sourceIds.includes(id);
  const picked = s?.sources.filter((x) => inScope(x.id)) ?? [];
  const allocated = picked.reduce((n, x) => n + x.taxShare, 0);
  const unverified = summaries?.some((x) => !x.tax.verified && !x.tax.configMissing);

  return (
    <FormDialog
      open={value !== null}
      onOpenChange={(o) => !o && onClose()}
      title="Export preview"
      subtitle={
        value
          ? [value.includeReceipts ? "Full report" : "Report without receipts", value.years.join(", "), ...(value.sourceIds ? [`${value.sourceIds.length} income sources`] : [])].join(" · ")
          : undefined
      }
      width={440}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" className="px-3" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="px-3.5"
            disabled={busy || !value}
            onClick={async () => {
              if (!value) return;
              setBusy(true);
              await onGenerate(value);
              setBusy(false);
            }}
          >
            <AppIcon name="download" />
            Generate PDF
          </Button>
        </div>
      }
    >
      <div className="rounded-card border border-rule p-4 shadow-[0_1px_0_rgba(0,0,0,0.02)]">
        {!s ? (
          <p className="py-8 text-center text-caption text-muted-foreground">{summaries ? "Nothing to preview." : "Preparing preview…"}</p>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="label-mono">SimpleTax / {s.taxYear}</p>
            <div>
              <p className="text-body font-semibold text-ink">{profile?.name}</p>
              {profile?.businessName && <p className="text-caption text-muted-foreground">{profile.businessName}</p>}
            </div>
            <div className="h-0.5 bg-ink" />
            {(value?.sourceIds
              ? [
                  ["Income · these sources", picked.reduce((n, x) => n + x.gross, 0)],
                  ["Allocated tax", s.tax.configMissing ? null : allocated],
                  ["Net after allocated tax", s.tax.configMissing ? null : picked.reduce((n, x) => n + x.net, 0) - allocated],
                ]
              : [
                  ["Income", s.tax.totalIncome],
                  ["Est. tax", s.tax.configMissing ? null : s.tax.taxDue],
                  ["Net kept", s.tax.configMissing ? null : s.tax.totalIncome - s.tax.taxDue],
                ]
            ).map(([k, v]) => (
              <div key={k as string} className="flex justify-between text-caption">
                <span className="text-muted-foreground">{k}</span>
                <span className="font-medium text-ink tabular-nums">{v === null ? "Unavailable" : money(v as number)}</span>
              </div>
            ))}
            {value?.sourceIds && !s.tax.configMissing && (
              <p className="text-caption text-muted-foreground">
                Allocated share of {money(s.tax.taxDue)} total estimated tax, computed on all income for {s.taxYear}.
              </p>
            )}
            <p className="text-caption text-muted-foreground">
              {s.incomes.filter((x) => inScope(x.sourceId)).length} payouts · {s.expenses.filter((x) => inScope(x.sourceId)).length} expenses ·{" "}
              {s.salary.filter((x) => inScope(x.sourceId)).length} payslips · {s.reliefs.length} reliefs
            </p>
          </div>
        )}
      </div>
      {summaries && summaries.length > 1 && (
        <div className="flex items-center justify-between text-caption">
          <Button variant="ghost" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <span className="text-muted-foreground">
            Year {page + 1} of {summaries.length}
          </span>
          <Button variant="ghost" size="sm" disabled={page >= summaries.length - 1} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </div>
      )}
      <Button variant="outline" onClick={onEdit}>
        Edit scope and sections
      </Button>
      {unverified && <p className="text-caption text-warning">Estimates · Tax bands not yet verified. Verify figures before filing.</p>}
    </FormDialog>
  );
}
