import { resolveYear } from "@/lib/year";
import type { ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { plural } from "@/lib/format";
import { SOURCE_ICON } from "@/lib/records";
import { api } from "@/api";
import { AppIcon } from "@/components/app-icon";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import {
  BorderedTable,
  EmptyState,
  MobileRow,
  SummaryBand,
  TableHead,
  TableRow,
  TableSection,
  WarningBanner,
  YearSelect,
  useMoney,
} from "@/components/kit";

export const Route = createFileRoute("/_app/")({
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
  component: Overview,
});

const SOURCE_COLUMNS = "minmax(0,1fr) 130px 120px 130px 16px";
const BAND_COLUMNS = "minmax(0,1fr) 64px 150px 130px";

function Overview() {
  const { years, taxYear, summary } = Route.useLoaderData();
  const money = useMoney();
  const t = summary.tax;
  const firstUse = summary.incomes.length === 0 && summary.salary.length === 0 && summary.expenses.length === 0;
  const header = (
    <PageHeader
      title="Overview"
      description="Your whole year at a glance — income, costs, and where they land."
      actions={<YearSelect years={years} current={taxYear} />}
    />
  );

  if (firstUse) {
    return (
      <div className="flex flex-col gap-6">
        {header}
        <EmptyState
          icon="layout-dashboard"
          title="Start with your income"
          body="Add your job or freelance business as an income source, then record payslips or payouts. Track costs and reliefs as you go."
          action={
            <Button asChild>
              <Link to="/income" search={{ year: taxYear }}>
                <AppIcon name="plus" />
                Add income source
              </Link>
            </Button>
          }
        />
      </div>
    );
  }

  if (t.configMissing) {
    return (
      <div className="flex flex-col gap-4">
        <div className="space-y-1">
          <h1 className="text-title font-semibold tracking-[-0.5px] text-ink">Estimate unavailable</h1>
          <p className="text-caption text-muted-foreground">Overview · {taxYear}</p>
        </div>
        <div className="flex gap-2 rounded-md bg-warning-tint px-3.5 py-2.5 text-caption text-warning">
          <AppIcon name="triangle-alert" />
          Tax guidance unavailable for {taxYear}. Recorded totals remain available.
        </div>
        <p className="text-body text-ink">Gross income · {money(t.totalIncome)}</p>
        <p className="text-body text-ink">Estimated tax · Unavailable</p>
        <p className="text-caption text-ink">Review supported year and tax band verification in Settings. No estimate should be treated as zero.</p>
        <div className="flex flex-wrap justify-end gap-2 border-t border-rule pt-3">
          <YearSelect years={years} current={taxYear} />
          <Button variant="outline" asChild>
            <Link to="/income" search={{ year: taxYear }}>
              View records
            </Link>
          </Button>
          <Button asChild>
            <Link to="/settings">Review tax settings</Link>
          </Button>
        </div>
      </div>
    );
  }

  const sources = summary.sources;

  return (
    <div className="flex flex-col gap-[18px] md:gap-5 lg:gap-6">
      {header}

      {!t.verified && (
        <WarningBanner
          action={
            <Link to="/settings" className="flex items-center gap-1.5 hover:underline">
              Review in Settings
              <AppIcon name="chevron-right" className="size-3.5" />
            </Link>
          }
        >
          Unverified tax bands. Estimates only — verify against FIRS before filing.
        </WarningBanner>
      )}

      <SummaryBand
        metrics={[
          { label: "Total income", kobo: t.totalIncome, hint: `${plural(sources.length, "income source")} · ${taxYear}` },
          { label: "Estimated tax", kobo: t.taxDue, hint: `${(t.effectiveRate * 100).toFixed(1)}% effective` },
          { label: "Net kept", kobo: t.totalIncome - t.taxDue, hint: "after estimated tax", tone: "action" },
        ]}
      />

      <div className="flex flex-col gap-5 lg:flex-row">
        <section className="flex min-w-0 flex-1 flex-col gap-2.5">
          <p className="label-mono">By income source</p>
          <BorderedTable>
            <TableSection show="wide">
              <TableHead columns={SOURCE_COLUMNS} labels={["Source", "Gross", "Costs", "Net", ""]} />
              {sources.map((s) => (
                <Link key={s.id} to="/sources/$id" params={{ id: String(s.id) }} search={{ year: taxYear }} className="block border-b border-rule last:border-b-0 hover:bg-wash/60">
                  <TableRow columns={SOURCE_COLUMNS} className="border-b-0">
                    <span className="flex min-w-0 items-center gap-2.5 font-medium">
                      <AppIcon name={SOURCE_ICON[s.type]!} className="text-muted-foreground" />
                      <span className="truncate">{s.name}</span>
                    </span>
                    <span className="tabular-nums">{money(s.gross)}</span>
                    <span className="text-muted-foreground tabular-nums" title={s.type === "salaried" && s.costs > 0 ? "Not deductible" : undefined}>
                      {s.costs === 0 ? "—" : money(s.costs)}
                    </span>
                    <span className="font-medium tabular-nums">{money(s.net)}</span>
                    <AppIcon name="chevron-right" className="text-muted-foreground" />
                  </TableRow>
                </Link>
              ))}
            </TableSection>
            <TableSection show="mobile">
              {sources.map((s) => (
                <Link key={s.id} to="/sources/$id" params={{ id: String(s.id) }} search={{ year: taxYear }} className="block border-b border-rule last:border-b-0">
                  <MobileRow className="gap-1.5 border-b-0">
                    <span className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2.5 text-control font-medium text-ink">
                        <AppIcon name={SOURCE_ICON[s.type]!} className="text-muted-foreground" />
                        {s.name}
                      </span>
                      <AppIcon name="chevron-right" className="text-muted-foreground" />
                    </span>
                    <span className="text-caption text-muted-foreground">
                      Gross {money(s.gross)}
                      {s.costs > 0 && ` · Costs ${money(s.costs)}`} · Net {money(s.net)}
                    </span>
                  </MobileRow>
                </Link>
              ))}
            </TableSection>
          </BorderedTable>
        </section>

        <section className="flex flex-col gap-2.5 rounded-card border border-rule py-2 lg:w-[300px]">
          <div className="px-4 py-2.5">
            <p className="label-mono">Tax snapshot</p>
          </div>
          <div>
            <Ledger label="Regime">{t.regime}</Ledger>
            <Ledger label="Taxable income">{money(t.taxableIncome)}</Ledger>
            <Ledger label="Reliefs applied">{money(t.totalReliefs)}</Ledger>
            <Ledger label="PAYE / WHT withheld">{money(t.taxAlreadyPaid)}</Ledger>
            <Ledger label={t.balance >= 0 ? "Balance to pay" : "Overpaid"} strong>
              {money(Math.abs(t.balance))}
            </Ledger>
          </div>
        </section>
      </div>

      {t.bandCharges.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <p className="label-mono">Bands applied</p>
          <BorderedTable>
            <TableSection show="wide">
              <TableHead columns={BAND_COLUMNS} labels={["Band", "Rate", "In band", "Tax"]} />
              {t.bandCharges.map((b, i) => (
                <TableRow key={i} columns={BAND_COLUMNS}>
                  <span className="truncate">{b.label}</span>
                  <span className="tabular-nums">{(b.rate * 100).toFixed(0)}%</span>
                  <span className="tabular-nums">{money(b.amountInBand)}</span>
                  <span className="font-medium tabular-nums">{money(b.tax)}</span>
                </TableRow>
              ))}
            </TableSection>
            <TableSection show="mobile">
              {t.bandCharges.map((b, i) => (
                <MobileRow key={i} className="flex-row items-center justify-between gap-1">
                  <span className="flex flex-col">
                    <span className="text-control text-ink">{b.label}</span>
                    <span className="text-caption text-muted-foreground">
                      {(b.rate * 100).toFixed(0)}% on {money(b.amountInBand)}
                    </span>
                  </span>
                  <span className="text-control font-medium text-ink tabular-nums">{money(b.tax)}</span>
                </MobileRow>
              ))}
            </TableSection>
          </BorderedTable>
        </section>
      )}

      <p className="text-caption text-muted-foreground">
        A preparation aid producing estimates only. It is not tax advice and not a filing tool.
      </p>
    </div>
  );
}

function Ledger({ label, strong, children }: { label: string; strong?: boolean; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-rule px-4 py-2.5">
      <span className="label-mono">{label}</span>
      <span className={strong ? "text-caption font-semibold text-ink tabular-nums" : "text-caption text-ink tabular-nums"}>{children}</span>
    </div>
  );
}
