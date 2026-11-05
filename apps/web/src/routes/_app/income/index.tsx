import { resolveYear } from "@/lib/year";
import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import type { SourceSummary } from "@simple-tax/core";
import { api } from "@/api";
import { AppIcon } from "@/components/app-icon";
import { PageHeader } from "@/components/page-header";
import { SourceDialog } from "@/components/source-dialog";
import { Button } from "@/components/ui/button";
import {
  BorderedTable,
  EmptyState,
  Footnote,
  MobileRow,
  SummaryBand,
  TableHead,
  TableRow,
  TableSection,
  TableTitle,
  YearSelect,
  useMoney,
} from "@/components/kit";
import { plural } from "@/lib/format";
import { EMPLOYMENT_TYPE_LABEL, SOURCE_ICON, SOURCE_TYPE_LABEL } from "@/lib/records";
import { useCurrency } from "@/lib/profile-context";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/income/")({
  validateSearch: (search: Record<string, unknown>) => {
    const s: { year?: number } = {};
    if (search.year != null) s.year = Number(search.year);
    return s;
  },
  loaderDeps: ({ search: { year } }) => ({ year }),
  loader: async ({ deps }) => {
    const { years } = await api.call("listYears");
    const taxYear = resolveYear(deps.year, years);
    const summary = await api.call("getSummary", { params: { year: taxYear } });
    return { years, taxYear, summary };
  },
  component: IncomePage,
});

const COLUMNS = "minmax(0,1fr) 110px 132px 132px 132px 132px 16px";
const COLUMNS_MD = "minmax(0,1fr) 140px 140px 150px 16px";

/** Income (board row 10): every job and side hustle, and what each earns, costs and owes. */
function IncomePage() {
  const { years, taxYear, summary } = Route.useLoaderData();
  const money = useMoney();
  const currency = useCurrency();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const rows = summary.sources;
  const t = summary.tax;
  const gross = rows.reduce((n, x) => n + x.gross, 0);
  const costs = rows.reduce((n, x) => n + x.costs, 0);
  const deductible = rows.reduce((n, x) => n + x.deductibleCosts, 0);
  const tracked = costs - deductible;
  const whole = (k: number) => money(k).replace(/\.00$/, "");
  const countOf = (x: SourceSummary) =>
    x.type === "salaried" ? summary.salary.filter((r) => r.sourceId === x.id).length : summary.incomes.filter((r) => r.sourceId === x.id).length;
  const open = (x: SourceSummary) => navigate({ to: "/sources/$id", params: { id: String(x.id) }, search: { year: taxYear } });

  const addButton = (
    <Button className="flex-1 md:flex-none" onClick={() => setAdding(true)}>
      <AppIcon name="plus" />
      Add income source
    </Button>
  );

  return (
    <div className="flex flex-col gap-5 lg:gap-7">
      <PageHeader
        title="Income"
        description="Every job and side hustle in one place — what each earns, costs and owes."
        actions={
          <>
            <YearSelect years={years} current={taxYear} />
            {addButton}
          </>
        }
      />

      {rows.length === 0 ? (
        <EmptyState
          icon="banknote"
          title="Add your first income source"
          body="A source is a job (payslips and PAYE) or a freelance business (payouts and job costs). Tax is worked out once on all of them."
          action={addButton}
        />
      ) : (
        <>
          <SummaryBand
            metrics={[
              { label: "Total gross", kobo: gross, hint: `${plural(rows.length, "source")} · ${taxYear}` },
              {
                label: "Costs",
                kobo: costs,
                hint: tracked > 0 ? `${whole(deductible)} deductible · ${whole(tracked)} tracked` : `${whole(deductible)} deductible`,
              },
              { label: "Net kept", kobo: gross - costs, hint: "Before personal tax", tone: "action" },
            ]}
          />

          <TableTitle title="Income sources" count={rows.length} note={`Amounts in ${currency} · ${taxYear}`} />
          <Footnote lead="One tax, shared.">
            Tax is computed once on all your income, then split across sources by their share of taxable income. Losses stay in their own source.
          </Footnote>

          <BorderedTable>
            <TableSection show="desktop">
              <TableHead columns={COLUMNS} labels={["Source", "Type", "Gross", "Costs", "Net", "Share of tax", ""]} />
              {rows.map((x) => (
                <SourceRow key={x.id} view="desktop" row={x} count={countOf(x)} taxYear={taxYear} money={money} unavailable={t.configMissing} onOpen={() => open(x)} />
              ))}
            </TableSection>
            <TableSection show="tablet">
              <TableHead columns={COLUMNS_MD} labels={["Source", "Costs", "Net", "Share of tax", ""]} />
              {rows.map((x) => (
                <SourceRow key={x.id} view="tablet" row={x} count={countOf(x)} taxYear={taxYear} money={money} unavailable={t.configMissing} onOpen={() => open(x)} />
              ))}
            </TableSection>
            <TableSection show="mobile">
              {rows.map((x) => (
                <SourceRow key={x.id} view="mobile" row={x} count={countOf(x)} taxYear={taxYear} money={money} unavailable={t.configMissing} onOpen={() => open(x)} />
              ))}
            </TableSection>
          </BorderedTable>
        </>
      )}

      <SourceDialog open={adding} onOpenChange={setAdding} taxYear={taxYear} />
    </div>
  );
}

/** "Full-time · 12 payslips" / "Brand and web design · 6 payouts". */
export function sourceSubtitle(x: SourceSummary, count: number) {
  const kind = x.type === "salaried" ? EMPLOYMENT_TYPE_LABEL[x.employmentType ?? "full-time"] : x.notes ?? x.businessName ?? "Freelance";
  return `${kind} · ${plural(count, x.type === "salaried" ? "payslip" : "payout")}`;
}

export function TypeChip({ type }: { type: SourceSummary["type"] }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 w-fit items-center gap-1.5 rounded-md border px-2 text-caption font-medium",
        type === "freelance" ? "border-action/20 bg-action-tint text-action" : "border-rule bg-wash text-ink",
      )}
    >
      <AppIcon name={SOURCE_ICON[type]!} className="size-3.5" />
      {SOURCE_TYPE_LABEL[type]}
    </span>
  );
}

function SourceRow({
  view,
  row: x,
  count,
  taxYear,
  money,
  unavailable,
  onOpen,
}: {
  view: "desktop" | "tablet" | "mobile";
  row: SourceSummary;
  count: number;
  taxYear: number;
  money: (k: number) => string;
  unavailable: boolean;
  onOpen: () => void;
}) {
  const name = (
    <button type="button" onClick={onOpen} className="flex min-w-0 flex-col items-start gap-0.5 text-left">
      <span className="flex max-w-full items-center gap-2">
        <span className="truncate font-medium text-ink hover:underline">{x.name}</span>
        {x.archived && <span className="rounded bg-wash px-1.5 text-caption text-muted-foreground">Archived</span>}
      </span>
      <span className="max-w-full truncate text-caption text-muted-foreground">{sourceSubtitle(x, count)}</span>
    </button>
  );
  const costs = (
    <span className="flex flex-col">
      <span className="tabular-nums">{money(x.costs)}</span>
      {x.costs > 0 && (
        <span className={cn("text-caption", x.type === "salaried" ? "text-warning" : "text-muted-foreground")}>
          {x.type === "salaried" ? "Not deductible" : "Deductible"}
        </span>
      )}
    </span>
  );
  const share = (
    <span className="flex flex-col">
      <span className="tabular-nums">{unavailable ? "—" : money(x.taxShare)}</span>
      {!unavailable && <span className="text-caption text-muted-foreground">{Math.round(x.share * 100)}% of tax</span>}
    </span>
  );
  const chevron = (
    <button type="button" onClick={onOpen} aria-label={`Open ${x.name}`} className="text-muted-foreground hover:text-ink">
      <AppIcon name="chevron-right" />
    </button>
  );
  if (view === "desktop")
    return (
      <TableRow columns={COLUMNS}>
        {name}
        <TypeChip type={x.type} />
        <span className="tabular-nums">{money(x.gross)}</span>
        {costs}
        <span className="font-medium tabular-nums">{money(x.net)}</span>
        {share}
        {chevron}
      </TableRow>
    );
  if (view === "tablet")
    return (
      <TableRow columns={COLUMNS_MD}>
        {name}
        {costs}
        <span className="font-medium tabular-nums">{money(x.net)}</span>
        {share}
        {chevron}
      </TableRow>
    );
  return (
    <MobileRow>
      <div className="flex items-center justify-between gap-3">
        <span className="truncate text-control font-semibold text-ink">{x.name}</span>
        <TypeChip type={x.type} />
      </div>
      <p className="text-caption text-muted-foreground">{sourceSubtitle(x, count)}</p>
      <div className="flex items-end justify-between gap-3">
        <div className="flex flex-col gap-1 text-caption text-muted-foreground">
          <span>Gross {money(x.gross)}</span>
          <span>
            Costs {money(x.costs)}
            {x.type === "salaried" && x.costs > 0 ? " · not deductible" : ""}
          </span>
        </div>
        <div className="flex flex-col items-end gap-0.5">
          <span className="text-caption text-muted-foreground">Share of tax</span>
          <span className="text-control font-semibold text-ink tabular-nums">{unavailable ? "—" : money(x.taxShare)}</span>
        </div>
      </div>
      <Button variant="outline" asChild>
        <Link to="/sources/$id" params={{ id: String(x.id) }} search={{ year: taxYear }}>
          Open source
          <AppIcon name="chevron-right" />
        </Link>
      </Button>
    </MobileRow>
  );
}
