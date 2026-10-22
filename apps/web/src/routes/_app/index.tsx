import { createFileRoute } from "@tanstack/react-router";
import { api } from "../../api";
import { Money, Card, Empty, YearPicker } from "../../ui";

export const Route = createFileRoute("/_app/")({
  validateSearch: (search: Record<string, unknown>) => {
    const s: { year?: number } = {};
    if (search.year != null) s.year = Number(search.year);
    return s;
  },
  loaderDeps: ({ search: { year } }) => ({ year }),
  loader: async ({ deps }) => {
    const { years } = await api.call("listYears");
    const taxYear = deps.year ?? years[0]!;
    const summary = await api.call("getSummary", { params: { year: taxYear } });
    return { years, taxYear, summary };
  },
  component: Overview,
});

function Overview() {
  const { years, taxYear, summary } = Route.useLoaderData();
  const t = summary.tax;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Tax year {taxYear}</h1>
          <p className="text-sm text-neutral-500">{t.regime}</p>
        </div>
        <YearPicker years={years} current={taxYear} />
      </div>

      {t.configMissing && (
        <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          <strong className="font-semibold">No tax bands configured for {taxYear}.</strong> Your records
          for this year are listed below and are safe, but no estimate can be produced. Add{" "}
          <code className="rounded bg-red-100 px-1">packages/core/src/configs/tax-{taxYear}.json</code> and
          register it in <code className="rounded bg-red-100 px-1">packages/core/src/tax.ts</code>. The app
          will not reuse another year&apos;s brackets — that would produce a confident number from the wrong rules.
        </div>
      )}

      {!t.configMissing && !t.verified && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <strong className="font-semibold">Unverified tax bands.</strong> Every number below is an{" "}
          <em>estimate</em> and is not suitable for filing until you verify the figures against FIRS and set{" "}
          <code className="rounded bg-amber-100 px-1">verified: true</code>.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Total income" value={t.totalIncome} sub="salary + side profit" />
        {!t.configMissing && (
          <>
            <Stat label="Estimated tax" value={t.taxDue} sub={`${(t.effectiveRate * 100).toFixed(1)}% effective`} />
            <Stat
              label={t.balance >= 0 ? "Estimated balance owed" : "Estimated overpayment"}
              value={Math.abs(t.balance)}
              sub={`after ${t.taxAlreadyPaid > 0 ? "PAYE/WHT already paid" : "no tax paid yet"}`}
              tone={t.balance > 0 ? "warn" : "good"}
            />
          </>
        )}
        {t.configMissing && (
          <div className="rounded-lg border border-neutral-200 bg-white p-5 sm:col-span-2">
            <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">Estimated tax</p>
            <p className="mt-1 text-2xl font-semibold text-neutral-400">unavailable</p>
            <p className="mt-1 text-xs text-neutral-500">
              Tax already paid this year: <Money kobo={t.taxAlreadyPaid} />
            </p>
          </div>
        )}
      </div>

      <Card title="How that number is reached">
        <table className="w-full text-sm">
          <tbody>
            <Row label="Employment income (gross salary)" value={t.employmentGross} />
            <Row label="Side income (gross received)" value={t.sideIncomeGross} />
            <Row label="Less: costs linked to specific jobs" value={-summary.linkedExpensesTotal} indent />
            <Row label="Less: general business overheads" value={-summary.overheadExpensesTotal} indent />
            <Row label="Side income profit" value={t.sideIncomeProfit} strong />
            <Row label="Total income" value={t.totalIncome} strong divide />
            {!t.configMissing && (
              <>
                <Row label="Less: pension, NHF, NHIS, life assurance" value={-t.statutoryDeductions} indent />
                <Row label="Less: rent relief" value={-t.rentRelief} indent />
                <Row label="Taxable income" value={t.taxableIncome} strong divide />
              </>
            )}
          </tbody>
        </table>
      </Card>

      <Card title="Tax bands applied">
        {t.configMissing ? (
          <Empty>No bracket file for {taxYear} — nothing to apply.</Empty>
        ) : t.bandCharges.length === 0 ? (
          <Empty>No taxable income for {taxYear}.</Empty>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-200 text-left text-xs uppercase tracking-wide text-neutral-500">
                <th className="pb-2 font-medium">Band</th>
                <th className="pb-2 text-right font-medium">Rate</th>
                <th className="pb-2 text-right font-medium">Amount in band</th>
                <th className="pb-2 text-right font-medium">Tax</th>
              </tr>
            </thead>
            <tbody>
              {t.bandCharges.map((b, i) => (
                <tr key={i} className="border-b border-neutral-100">
                  <td className="py-2">{b.label}</td>
                  <td className="py-2 text-right tabular-nums">{(b.rate * 100).toFixed(0)}%</td>
                  <td className="py-2 text-right"><Money kobo={b.amountInBand} /></td>
                  <td className="py-2 text-right"><Money kobo={b.tax} /></td>
                </tr>
              ))}
              <tr className="font-semibold">
                <td className="py-2" colSpan={3}>Total tax due</td>
                <td className="py-2 text-right"><Money kobo={t.taxDue} /></td>
              </tr>
              <tr className="text-neutral-600">
                <td className="py-1" colSpan={3}>Less PAYE deducted by employer</td>
                <td className="py-1 text-right"><Money kobo={-t.taxAlreadyPaid} /></td>
              </tr>
              <tr className="border-t border-neutral-300 font-semibold">
                <td className="py-2" colSpan={3}>{t.balance >= 0 ? "Balance to pay" : "Overpaid"}</td>
                <td className="py-2 text-right"><Money kobo={Math.abs(t.balance)} /></td>
              </tr>
            </tbody>
          </table>
        )}
      </Card>

      <p className="text-center text-xs text-neutral-500">
        This is a preparation aid producing estimates only. It is not tax advice and not a filing tool.
      </p>
    </div>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: number; sub?: string; tone?: "warn" | "good" }) {
  const color = tone === "warn" ? "text-amber-700" : tone === "good" ? "text-emerald-700" : "text-neutral-900";
  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-5">
      <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">{label}</p>
      <p className={`mt-1 text-2xl font-semibold ${color}`}><Money kobo={value} /></p>
      {sub && <p className="mt-1 text-xs text-neutral-500">{sub}</p>}
    </div>
  );
}

function Row({ label, value, indent, strong, divide }: { label: string; value: number; indent?: boolean; strong?: boolean; divide?: boolean }) {
  return (
    <tr className={divide ? "border-t border-neutral-300" : ""}>
      <td className={`py-1.5 ${indent ? "pl-6 text-neutral-600" : ""} ${strong ? "font-semibold" : ""}`}>{label}</td>
      <td className={`py-1.5 text-right ${strong ? "font-semibold" : ""} ${value < 0 ? "text-neutral-500" : ""}`}>
        <Money kobo={value} />
      </td>
    </tr>
  );
}
