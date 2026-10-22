import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { api } from "../../api";
import { Money, Card, Field, Empty, YearPicker, inputClass, buttonClass } from "../../ui";
import { useFormSubmit, runMutation } from "../../forms";

export const Route = createFileRoute("/_app/salary")({
  validateSearch: (search: Record<string, unknown>) => {
    const s: { year?: number } = {};
    if (search.year != null) s.year = Number(search.year);
    return s;
  },
  loaderDeps: ({ search: { year } }) => ({ year }),
  loader: async ({ deps }) => {
    const { years } = await api.call("listYears");
    const taxYear = deps.year ?? years[0]!;
    const rows = await api.call("listSalary", { params: { year: taxYear } });
    return { years, taxYear, rows };
  },
  component: SalaryPage,
});

function SalaryPage() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const submit = useFormSubmit();

  const sum = (k: "grossPay" | "payeDeducted" | "pension" | "nhf" | "nhis") =>
    data.rows.reduce((s, r) => s + r[k], 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Salary — {data.taxYear}</h1>
        <YearPicker years={data.years} current={data.taxYear} />
      </div>
      <p className="text-sm text-neutral-600">
        Enter one row per payslip, or a single row for the whole year if you have the annual figures.
        The PAYE your employer already deducted is subtracted from the final estimate, so what you see
        on the overview is what&apos;s <em>left</em> to settle.
      </p>

      <Card title="Add salary record">
        <form
          onSubmit={(e) =>
            submit(e, (fields, files) => api.call("createSalary", { fields: fields as never, files }))
          }
          className="grid gap-4 sm:grid-cols-3"
        >
          <input type="hidden" name="taxYear" value={data.taxYear} />
          <Field label="Employer">
            <input name="employer" required placeholder="Company Ltd" className={inputClass} />
          </Field>
          <Field label="Period" hint="e.g. Jan 2026, or FY2026">
            <input name="periodLabel" required placeholder="FY2026" className={inputClass} />
          </Field>
          <Field label="Gross pay (₦)">
            <input name="grossPayNaira" required inputMode="decimal" className={inputClass} />
          </Field>
          <Field label="PAYE deducted (₦)" hint="From your payslip">
            <input name="payeDeductedNaira" inputMode="decimal" placeholder="0" className={inputClass} defaultValue="0" />
          </Field>
          <Field label="Pension (₦)" hint="Your own contribution">
            <input name="pensionNaira" inputMode="decimal" placeholder="0" className={inputClass} defaultValue="0" />
          </Field>
          <Field label="NHF (₦)">
            <input name="nhfNaira" inputMode="decimal" placeholder="0" className={inputClass} defaultValue="0" />
          </Field>
          <Field label="NHIS (₦)">
            <input name="nhisNaira" inputMode="decimal" placeholder="0" className={inputClass} defaultValue="0" />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Payslip image" hint="Optional, but it makes the export self-supporting.">
              <input type="file" name="files" multiple accept="image/*,application/pdf" className={inputClass} />
            </Field>
          </div>
          <div className="sm:col-span-3">
            <button className={buttonClass}>Add salary record</button>
          </div>
        </form>
      </Card>

      <Card title={`${data.rows.length} record${data.rows.length === 1 ? "" : "s"}`}>
        {data.rows.length === 0 ? <Empty>No salary recorded for {data.taxYear}.</Empty> : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-200 text-left text-xs uppercase tracking-wide text-neutral-500">
                <th className="pb-2 font-medium">Period</th>
                <th className="pb-2 font-medium">Employer</th>
                <th className="pb-2 text-right font-medium">Gross</th>
                <th className="pb-2 text-right font-medium">PAYE</th>
                <th className="pb-2 text-right font-medium">Pension</th>
                <th className="pb-2 text-right font-medium">NHF</th>
                <th className="pb-2 text-right font-medium">NHIS</th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.id} className="border-b border-neutral-100">
                  <td className="py-2">{r.periodLabel}</td>
                  <td className="py-2">{r.employer}</td>
                  <td className="py-2 text-right"><Money kobo={r.grossPay} /></td>
                  <td className="py-2 text-right"><Money kobo={r.payeDeducted} /></td>
                  <td className="py-2 text-right"><Money kobo={r.pension} /></td>
                  <td className="py-2 text-right"><Money kobo={r.nhf} /></td>
                  <td className="py-2 text-right"><Money kobo={r.nhis} /></td>
                  <td className="py-2 text-right">
                    <div className="flex justify-end gap-2">
                      <Link to="/salary/$id/edit" params={{ id: String(r.id) }} search={{ year: data.taxYear }} className="text-xs text-neutral-500 hover:text-neutral-900">
                        edit
                      </Link>
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          runMutation(() => api.call("deleteSalary", { params: { id: r.id } })).then(() => router.invalidate());
                        }}
                      >
                        <button className="text-xs text-neutral-400 hover:text-red-600">delete</button>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
              <tr className="font-semibold">
                <td className="py-2" colSpan={2}>Total</td>
                <td className="py-2 text-right"><Money kobo={sum("grossPay")} /></td>
                <td className="py-2 text-right"><Money kobo={sum("payeDeducted")} /></td>
                <td className="py-2 text-right"><Money kobo={sum("pension")} /></td>
                <td className="py-2 text-right"><Money kobo={sum("nhf")} /></td>
                <td className="py-2 text-right"><Money kobo={sum("nhis")} /></td>
                <td />
              </tr>
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
