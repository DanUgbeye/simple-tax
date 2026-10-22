import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { api } from "../../api";
import { Money, Card, Field, Empty, YearPicker, inputClass, buttonClass } from "../../ui";
import { useFormSubmit, runMutation } from "../../forms";

export const Route = createFileRoute("/_app/income")({
  validateSearch: (search: Record<string, unknown>) => {
    const s: { year?: number } = {};
    if (search.year != null) s.year = Number(search.year);
    return s;
  },
  loaderDeps: ({ search: { year } }) => ({ year }),
  loader: async ({ deps }) => {
    const { years } = await api.call("listYears");
    const taxYear = deps.year ?? years[0]!;
    const rows = await api.call("listIncome", { params: { year: taxYear } });
    return { years, taxYear, rows };
  },
  component: IncomePage,
});

function IncomePage() {
  const { years, taxYear, rows } = Route.useLoaderData();
  const submit = useFormSubmit();
  const router = useRouter();

  const gross = rows.reduce((s, r) => s + r.grossAmount, 0);
  const costs = rows.reduce((s, r) => s + r.linkedTotal, 0);
  const crossYearCount = rows.reduce((n, r) => n + r.crossYearExpenseIds.length, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Side income — {taxYear}</h1>
        <YearPicker years={years} current={taxYear} />
      </div>

      {crossYearCount > 0 && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <strong className="font-semibold">
            {crossYearCount} linked cost{crossYearCount === 1 ? "" : "s"} fall{crossYearCount === 1 ? "s" : ""} in another tax year.
          </strong>{" "}
          Net below is the true economics of each job — gross minus every cost, whenever paid.
          Tax relief for those costs lands in the year they were paid, so the overview&apos;s
          deduction for {taxYear} will be smaller than the total shown here. Both figures are correct.
        </div>
      )}

      <Card title="Record a payout">
        <form
          onSubmit={(e) =>
            submit(e, (fields, files) => api.call("createIncome", { fields: fields as never, files }))
          }
          className="grid gap-4 sm:grid-cols-2"
        >
          <Field label="Date received">
            <input type="date" name="date" required className={inputClass} defaultValue={`${taxYear}-01-01`} />
          </Field>
          <Field label="Client">
            <input name="client" required placeholder="Acme Ltd" className={inputClass} />
          </Field>
          <Field label="Gross amount (₦)" hint="The full amount that hit your account — before anything you paid out.">
            <input name="grossAmountNaira" required inputMode="decimal" placeholder="150000" className={inputClass} />
          </Field>
          <Field label="Withholding tax deducted (₦)" hint="If the client withheld WHT, put it here. It counts as tax already paid.">
            <input name="whtDeductedNaira" inputMode="decimal" placeholder="0" className={inputClass} defaultValue="0" />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Description">
              <input name="description" placeholder="Landing page build" className={inputClass} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Invoice / proof of payment" hint="Images preferred. PDFs are converted to images automatically.">
              <input type="file" name="files" multiple accept="image/*,application/pdf" className={inputClass} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <button className={buttonClass}>Add income</button>
          </div>
        </form>
      </Card>

      <Card
        title={`${rows.length} payout${rows.length === 1 ? "" : "s"}`}
        right={
          <span className="text-sm text-neutral-600">
            Gross <Money kobo={gross} className="font-medium" /> · costs <Money kobo={costs} className="font-medium" /> · net{" "}
            <Money kobo={gross - costs} className="font-semibold text-emerald-700" />
          </span>
        }
      >
        {rows.length === 0 ? (
          <Empty>Nothing recorded for {taxYear} yet.</Empty>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {rows.map((r) => (
              <li key={r.id} className="py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <p className="font-medium">{r.client}</p>
                    <p className="text-xs text-neutral-500">
                      {r.date}
                      {r.description ? ` · ${r.description}` : ""}
                      {r.attachmentCount > 0 ? ` · ${r.attachmentCount} receipt${r.attachmentCount === 1 ? "" : "s"}` : " · no receipt"}
                    </p>
                  </div>
                  <div className="text-right text-sm">
                    <Money kobo={r.grossAmount} className="font-medium" />
                    {r.linkedTotal > 0 && (
                      <p className="text-xs text-neutral-500">
                        net <Money kobo={r.net} className="font-medium text-emerald-700" />
                      </p>
                    )}
                  </div>
                </div>

                {r.linkedExpenses.length > 0 && (
                  <ul className="mt-2 space-y-1 border-l-2 border-emerald-200 pl-3">
                    {r.linkedExpenses.map((e) => (
                      <li key={e.id} className="flex justify-between gap-3 text-xs text-neutral-600">
                        <span>
                          paid out → {e.vendor}{e.description ? ` (${e.description})` : ""}
                          {r.crossYearExpenseIds.includes(e.id) && (
                            <span className="ml-1 rounded bg-amber-100 px-1 text-amber-900">deducted in {e.taxYear}</span>
                          )}
                        </span>
                        <Money kobo={e.amount} />
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-2 flex gap-3 text-xs">
                  <Link to="/expenses" search={{ year: taxYear, link: r.id }} className="text-emerald-700 hover:underline">
                    + record a cost against this job
                  </Link>
                  <Link to="/income/$id/edit" params={{ id: String(r.id) }} className="text-neutral-500 hover:text-neutral-900">
                    edit
                  </Link>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      runMutation(() => api.call("deleteIncome", { params: { id: r.id } })).then(() => router.invalidate());
                    }}
                  >
                    <button className="text-neutral-400 hover:text-red-600">delete</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
