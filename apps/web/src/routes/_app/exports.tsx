import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { api } from "@/api";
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
  SelectField,
  TableHead,
  TableRow,
  TableSection,
  YearSelect,
} from "@/components/kit";
import { getSession } from "@/lib/auth";
import { longDate } from "@/lib/format";
import { paginate } from "@/lib/records";

export const Route = createFileRoute("/_app/exports")({
  validateSearch: (search: Record<string, unknown>) => {
    const s: { year?: number } = {};
    if (search.year != null) s.year = Number(search.year);
    return s;
  },
  loaderDeps: ({ search: { year } }) => ({ year }),
  loader: async ({ deps }) => {
    const { years } = await api.call("listYears");
    return { years, taxYear: deps.year ?? years[0]! };
  },
  component: ExportsPage,
});

/**
 * Export history lives on this device only (board: "Stays on this device").
 * Reports are produced by the print view, so every entry can be reopened.
 */
type ExportEntry = { id: string; createdAt: string; year: number; receipts: boolean };

const storeKey = () => `simple-tax.exports.v1.${getSession()?.id ?? "anon"}`;

function loadHistory(): ExportEntry[] {
  try {
    return JSON.parse(localStorage.getItem(storeKey()) ?? "[]") as ExportEntry[];
  } catch {
    return [];
  }
}

function saveHistory(list: ExportEntry[]) {
  try {
    localStorage.setItem(storeKey(), JSON.stringify(list));
  } catch {
    // storage unavailable: history just won't persist
  }
}

const COLUMNS = "170px minmax(0,1fr) 80px 80px 120px 150px";
const COLUMNS_MD = "130px minmax(0,1fr) 64px 110px 120px";

function ExportsPage() {
  const { years, taxYear } = Route.useLoaderData();
  const navigate = useNavigate();
  const [history, setHistory] = useState<ExportEntry[]>([]);
  const [open, setOpen] = useState(false);
  const [removing, setRemoving] = useState<ExportEntry | null>(null);
  const [page, setPage] = useState(1);
  useEffect(() => setHistory(loadHistory()), []);

  const sorted = [...history].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const paged = paginate(sorted, page);
  const openReport = (e: Pick<ExportEntry, "year" | "receipts">) => navigate({ to: "/report", search: { year: e.year, receipts: e.receipts } });

  const exportButton = (
    <Button className="flex-1 md:flex-none" onClick={() => setOpen(true)}>
      <AppIcon name="download" />
      Export report
    </Button>
  );
  const when = (iso: string) => `${longDate(iso.slice(0, 10))} · ${iso.slice(11, 16)}`;
  const scope = (e: ExportEntry) => (e.receipts ? "Full report" : "Report without receipts");
  const ready = (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-action-tint px-2.5 py-1 text-caption font-medium text-action">
      <AppIcon name="circle-check" className="size-[13px]" />
      Ready
    </span>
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
          body="Export a year’s income, expenses, tax estimate and receipts as a PDF you can keep or share with your accountant."
          action={exportButton}
        />
      ) : (
        <>
          <div className="flex items-end justify-between gap-3">
            <p className="flex items-end gap-2">
              <span className="label-mono">Export history</span>
              <span className="text-caption text-muted-foreground">/ {history.length}</span>
            </p>
            <span className="text-caption text-muted-foreground">Newest first</span>
          </div>
          <BorderedTable>
            <TableSection show="desktop">
              <TableHead columns={COLUMNS} labels={["Date", "Scope", "Years", "Format", "Status", <span className="block text-right">Actions</span>]} />
              {paged.rows.map((e) => (
                <TableRow key={e.id} columns={COLUMNS}>
                  <span className="text-caption text-muted-foreground">{when(e.createdAt)}</span>
                  <span className="truncate font-medium">{scope(e)}</span>
                  <span>{e.year}</span>
                  <span>PDF</span>
                  {ready}
                  <div className="flex items-center justify-end gap-3.5">
                    <RowAction icon="external-link" onClick={() => openReport(e)} label={`Open ${scope(e)} ${e.year}`}>
                      Open
                    </RowAction>
                    <RowAction icon="trash-2" tone="danger" onClick={() => setRemoving(e)} label={`Delete export from ${when(e.createdAt)}`}>
                      Delete
                    </RowAction>
                  </div>
                </TableRow>
              ))}
            </TableSection>
            <TableSection show="tablet">
              <TableHead columns={COLUMNS_MD} labels={["Date", "Scope", "Years", "Status", <span className="block text-right">Actions</span>]} />
              {paged.rows.map((e) => (
                <TableRow key={e.id} columns={COLUMNS_MD}>
                  <span className="text-caption text-muted-foreground">{when(e.createdAt)}</span>
                  <span className="truncate font-medium">{scope(e)}</span>
                  <span>{e.year}</span>
                  {ready}
                  <div className="flex justify-end">
                    <RowAction icon="external-link" onClick={() => openReport(e)}>
                      Open
                    </RowAction>
                  </div>
                </TableRow>
              ))}
            </TableSection>
            <TableSection show="mobile">
              {paged.rows.map((e) => (
                <MobileRow key={e.id}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="truncate text-control font-semibold text-ink">
                      {scope(e)} · {e.year}
                    </span>
                    {ready}
                  </div>
                  <p className="text-caption text-muted-foreground">{when(e.createdAt)} · PDF</p>
                  <div className="flex gap-2">
                    <Button variant="outline" className="flex-1" onClick={() => openReport(e)}>
                      Open
                    </Button>
                    <Button variant="outline" className="text-danger hover:text-danger" onClick={() => setRemoving(e)} aria-label="Delete export">
                      <AppIcon name="trash-2" />
                    </Button>
                  </div>
                </MobileRow>
              ))}
            </TableSection>
          </BorderedTable>
          <Pagination page={paged.current} pages={paged.pages} onPage={setPage} />
        </>
      )}
      <Footnote lead="Stays on this device.">Reports never leave this machine. Reopen any export from its history row.</Footnote>

      <ExportDialog
        open={open}
        onOpenChange={setOpen}
        years={years}
        taxYear={taxYear}
        onExport={(year, receipts) => {
          const entry: ExportEntry = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), year, receipts };
          const next = [entry, ...loadHistory()];
          saveHistory(next);
          setHistory(next);
          setOpen(false);
          openReport(entry);
        }}
      />
      <ConfirmDelete
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Delete saved export?"
        body={removing ? `The ${removing.year} export from ${when(removing.createdAt)} will be removed from this list. Your records are not affected.` : ""}
        onConfirm={() => {
          if (!removing) return;
          const next = loadHistory().filter((e) => e.id !== removing.id);
          saveHistory(next);
          setHistory(next);
          toast.success("Export removed");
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
  onExport,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  years: number[];
  taxYear: number;
  onExport: (year: number, receipts: boolean) => void;
}) {
  const [scope, setScope] = useState<"current" | "other">("current");
  const [other, setOther] = useState(String(years.find((y) => y !== taxYear) ?? taxYear));
  const [receipts, setReceipts] = useState(true);
  const year = scope === "current" ? taxYear : Number(other);

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Export report"
      subtitle="Choose which tax year to include"
      width={400}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" className="px-3" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button className="px-3.5" onClick={() => onExport(year, receipts)}>
            <AppIcon name="download" />
            Preview report
          </Button>
        </div>
      }
    >
      <p className="text-caption text-muted-foreground">PDF · income, expenses, salary, reliefs and the tax estimate for the year. Generated on this device.</p>
      <div className="flex flex-col">
        <p className="text-caption font-medium text-ink">Report scope</p>
        <RadioGroup value={scope} onValueChange={(v) => setScope(v as "current" | "other")} className="gap-0">
          <label className="flex h-10 items-center gap-2.5 text-control text-ink pointer-coarse:h-11">
            <RadioGroupItem value="current" />
            Current year · {taxYear}
          </label>
          <label className="flex h-10 items-center gap-2.5 text-control text-ink pointer-coarse:h-11">
            <RadioGroupItem value="other" disabled={years.length < 2} />
            Another year
          </label>
        </RadioGroup>
      </div>
      {scope === "other" && (
        <SelectField label="Year" required value={other} onValueChange={setOther} options={years.map((y) => ({ value: String(y), label: String(y) }))} />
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
