import { createFileRoute } from "@tanstack/react-router";
import { Fragment } from "react";
import { api, fileUrl } from "../../api";
import { Link } from "@tanstack/react-router";
import { Money } from "../../ui";
import { AppIcon } from "@/components/app-icon";
import { YearSelect } from "@/components/kit";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_app/report")({
  validateSearch: (search: Record<string, unknown>) => {
    const s: { year?: number; receipts?: boolean } = {};
    if (search.year != null) s.year = Number(search.year);
    if (search.receipts != null) s.receipts = search.receipts !== false && search.receipts !== "false";
    return s;
  },
  loaderDeps: ({ search: { year } }) => ({ year }),
  loader: async ({ deps }) => {
    const { years } = await api.call("listYears");
    const taxYear = deps.year ?? years[0]!;
    const [summary, groups, incomes] = await Promise.all([
      api.call("getSummary", { params: { year: taxYear } }),
      api.call("listReceiptGroups", { params: { year: taxYear } }),
      api.call("allIncomes"),
    ]);
    return { years, taxYear, summary, groups, incomes };
  },
  component: ReportPage,
});

function ReportPage() {
  const data = Route.useLoaderData();
  const { receipts = true } = Route.useSearch();
  const s = data.summary;
  const t = s.tax;

  const clientOf = (id: number | null) => {
    if (id === null) return "general overhead";
    const inc = data.incomes.find((i) => i.id === id);
    if (!inc) return "linked job missing";
    return inc.taxYear === data.taxYear ? inc.client : `${inc.client} (${inc.taxYear} job)`;
  };

  const crossYearCount = s.incomes.reduce((n, i) => n + i.crossYearExpenseIds.length, 0);

  return (
    <div className="space-y-8 print:space-y-6">
      <div className="flex flex-col gap-3 print:hidden">
        <Link to="/exports" className="flex h-10 items-center gap-2 text-control text-muted-foreground hover:text-ink">
          <AppIcon name="arrow-left" />
          Exports
        </Link>
        <div className="flex flex-col gap-3 rounded-card bg-wash px-4 py-3 md:flex-row md:items-center md:justify-between">
          <p className="text-caption text-muted-foreground">
            Report preview. Choose &ldquo;Save as PDF&rdquo; in the print dialog.{receipts ? " Receipts are included at the end." : " Receipt appendix left out."}
          </p>
          <div className="flex items-center gap-2">
            <YearSelect years={data.years} current={data.taxYear} />
            <PrintButton />
          </div>
        </div>
      </div>

      <header className="border-b border-rule pb-4">
        <h1 className="text-title font-semibold tracking-[-0.5px] text-ink">Income &amp; expense record — {data.taxYear}</h1>
        <p className="text-sm text-muted-foreground">{t.regime}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Generated {new Date().toISOString().slice(0, 10)}. Estimate only — not tax advice, not a filing document.
          {t.configMissing
            ? ` No tax bands are configured for ${data.taxYear}, so this document reports transactions only — it contains no tax estimate.`
            : !t.verified && " Tax bands in this document are UNVERIFIED."}
        </p>
      </header>

      <Section title="Summary">
        <table className="w-full text-sm">
          <tbody>
            <Row label="Employment income (gross salary)" value={t.employmentGross} />
            <Row label="Side income (gross received)" value={t.sideIncomeGross} />
            <Row label="Less: costs linked to specific jobs" value={-s.linkedExpensesTotal} indent />
            <Row label="Less: general business overheads" value={-s.overheadExpensesTotal} indent />
            <Row label="Side income profit" value={t.sideIncomeProfit} strong />
            <Row label="Total income" value={t.totalIncome} strong divide />
            {t.configMissing ? (
              <Row label="PAYE / WHT already paid" value={t.taxAlreadyPaid} indent />
            ) : (
              <>
                <Row label="Less: pension, NHF, NHIS, life assurance" value={-t.statutoryDeductions} indent />
                <Row label="Less: rent relief" value={-t.rentRelief} indent />
                <Row label="Taxable income" value={t.taxableIncome} strong divide />
                <Row label="Estimated tax due" value={t.taxDue} strong />
                <Row label="Less: PAYE / WHT already paid" value={-t.taxAlreadyPaid} indent />
                <Row label={t.balance >= 0 ? "Estimated balance to pay" : "Estimated overpayment"} value={Math.abs(t.balance)} strong divide />
              </>
            )}
          </tbody>
        </table>
      </Section>

      {s.salary.length > 0 && (
        <Section title="Employment income">
          <Table head={["Period", "Employer", "Gross", "PAYE", "Pension", "NHF", "NHIS"]}>
            {s.salary.map((r) => (
              <tr key={r.id} className="border-b border-rule">
                <Td>{r.periodLabel}</Td><Td>{r.employer}</Td>
                <Td num><Money kobo={r.grossPay} /></Td>
                <Td num><Money kobo={r.payeDeducted} /></Td>
                <Td num><Money kobo={r.pension} /></Td>
                <Td num><Money kobo={r.nhf} /></Td>
                <Td num><Money kobo={r.nhis} /></Td>
              </tr>
            ))}
          </Table>
        </Section>
      )}

      {s.incomes.length > 0 && (
        <Section title="Side income — gross, costs and net">
          <Table head={["Date", "Client", "Description", "Gross", "Job costs", "Net"]}>
            {s.incomes.map((r) => (
              <Fragment key={r.id}>
                <tr className="border-b border-rule">
                  <Td>{r.date}</Td><Td>{r.client}</Td><Td>{r.description ?? ""}</Td>
                  <Td num><Money kobo={r.grossAmount} /></Td>
                  <Td num><Money kobo={r.linkedTotal} /></Td>
                  <Td num><strong><Money kobo={r.net} /></strong></Td>
                </tr>
                {r.linkedExpenses.map((e) => (
                  <tr key={`e${e.id}`} className="text-xs text-muted-foreground">
                    <Td /><Td colSpan={2}>
                      ↳ paid to {e.vendor}{e.description ? ` — ${e.description}` : ""}
                      {r.crossYearExpenseIds.includes(e.id) ? ` — deducted in ${e.taxYear}` : ""}
                    </Td>
                    <Td /><Td num><Money kobo={e.amount} /></Td><Td />
                  </tr>
                ))}
              </Fragment>
            ))}
            <tr className="font-semibold">
              <Td colSpan={3}>Total</Td>
              <Td num><Money kobo={t.sideIncomeGross} /></Td>
              <Td num><Money kobo={s.incomes.reduce((n, i) => n + i.linkedTotal, 0)} /></Td>
              <Td num><Money kobo={s.incomes.reduce((n, i) => n + i.net, 0)} /></Td>
            </tr>
          </Table>
          {crossYearCount > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              Job costs above include {crossYearCount} payment{crossYearCount === 1 ? "" : "s"} made in
              another tax year, marked inline. Those are deducted in the year paid, so the
              &ldquo;Expenses claimed&rdquo; total below — which drives the tax computation — is
              deliberately smaller than the job costs shown here.
            </p>
          )}
        </Section>
      )}

      {s.expenses.length > 0 && (
        <Section title="Expenses claimed">
          <Table head={["Date", "Paid to", "Category", "Against job", "Amount"]}>
            {s.expenses.map((r) => (
              <tr key={r.id} className="border-b border-rule">
                <Td>{r.date}</Td><Td>{r.vendor}</Td><Td>{r.category}</Td>
                <Td>{clientOf(r.incomeId)}</Td>
                <Td num><Money kobo={r.amount} /></Td>
              </tr>
            ))}
            <tr className="font-semibold">
              <Td colSpan={4}>Total deductible</Td>
              <Td num><Money kobo={t.totalDeductibleExpenses} /></Td>
            </tr>
          </Table>
        </Section>
      )}

      {receipts && <Section title={`Supporting receipts (${data.groups.reduce((n, g) => n + g.images.length, 0)})`}>
        {data.groups.length === 0 ? (
          <p className="text-sm text-muted-foreground">No receipts attached for {data.taxYear}.</p>
        ) : (
          <div className="space-y-6">
            {data.groups.map((g, i) => (
              <div key={i} className="break-inside-avoid">
                <p className="text-sm font-semibold">{g.heading}</p>
                <p className="mb-2 text-xs text-muted-foreground">{g.subheading}</p>
                <div className="grid grid-cols-2 gap-3">
                  {g.images.map((img) => (
                    <img
                      key={img.id}
                      src={fileUrl(img.filename)}
                      alt={`${img.originalName} page ${img.pageNumber}`}
                      className="w-full rounded border border-rule"
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>}
    </div>
  );
}

function PrintButton() {
  // window.print is only available in the browser; this component renders only
  // after hydration on the client.
  if (typeof window === "undefined") return null;
  return (
    <Button onClick={() => window.print()}>
      <AppIcon name="download" />
      Save as PDF
    </Button>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="break-inside-avoid">
      <h2 className="label-mono mb-2">{title}</h2>
      {children}
    </section>
  );
}

function Table({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-rule text-left font-mono text-micro uppercase tracking-[1.2px] text-muted-foreground">
          {head.map((h, i) => (
            <th key={h} className={`pb-1 font-medium ${i >= 3 ? "text-right" : ""}`}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

function Td({ children, num, colSpan }: { children?: React.ReactNode; num?: boolean; colSpan?: number }) {
  return <td colSpan={colSpan} className={`py-1.5 ${num ? "text-right tabular-nums" : ""}`}>{children}</td>;
}

function Row({ label, value, indent, strong, divide }: { label: string; value: number; indent?: boolean; strong?: boolean; divide?: boolean }) {
  return (
    <tr className={divide ? "border-t border-rule" : ""}>
      <td className={`py-1.5 ${indent ? "pl-6 text-muted-foreground" : ""} ${strong ? "font-semibold" : ""}`}>{label}</td>
      <td className={`py-1.5 text-right tabular-nums ${strong ? "font-semibold" : ""}`}><Money kobo={value} /></td>
    </tr>
  );
}
