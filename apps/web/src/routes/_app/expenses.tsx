import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { api } from "../../api";
import { Money, Card, Field, Empty, YearPicker, inputClass, buttonClass } from "../../ui";
import { useFormSubmit, runMutation } from "../../forms";
import type { Expense } from "@simple-tax/core";

export const Route = createFileRoute("/_app/expenses")({
  validateSearch: (search: Record<string, unknown>) => {
    const s: { year?: number; link?: number } = {};
    if (search.year != null) s.year = Number(search.year);
    if (search.link != null) s.link = Number(search.link);
    return s;
  },
  loaderDeps: ({ search }) => ({ year: search.year, link: search.link }),
  loader: async ({ deps }) => {
    const { years } = await api.call("listYears");
    const taxYear = deps.year ?? years[0]!;
    const [rows, incomes, allIncomes] = await Promise.all([
      api.call("listExpenses", { params: { year: taxYear } }),
      api.call("listIncome", { params: { year: taxYear } }),
      api.call("allIncomes"),
    ]);
    return { years, taxYear, rows, incomes, allIncomes, presetLink: deps.link };
  },
  component: ExpensesPage,
});

export const CATEGORIES = [
  "subcontractor", "materials", "software", "equipment",
  "travel", "internet & phone", "professional fees", "bank charges", "other",
] as const;

function ExpensesPage() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const submit = useFormSubmit();

  const linked = data.rows.filter((r) => r.incomeId !== null);
  const overhead = data.rows.filter((r) => r.incomeId === null);
  // Links can point at a job in another tax year, so resolve against every
  // income rather than just this year's.
  const labelForLink = (id: number | null) => {
    if (id === null) return null;
    const inc = data.allIncomes.find((i) => i.id === id);
    if (!inc) return "linked job missing";
    return inc.taxYear === data.taxYear ? `against ${inc.client}` : `against ${inc.client} (${inc.taxYear} job)`;
  };

  // The dropdown always includes the currently-linked job even when it belongs
  // to another year — otherwise saving the form would silently destroy the link.
  const dropdownOptions: Array<{ id: number; date: string; client: string; grossAmount: number; taxYear: number }> = [...data.incomes];
  for (const inc of data.allIncomes) {
    if (!dropdownOptions.some((o) => o.id === inc.id)) dropdownOptions.unshift(inc);
  }

  const presetLink = data.presetLink != null ? String(data.presetLink) : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Expenses — {data.taxYear}</h1>
        <YearPicker years={data.years} current={data.taxYear} />
      </div>

      <Card title="Record an expense">
        <form
          onSubmit={(e) =>
            submit(e, (fields, files) => api.call("createExpense", { fields: fields as never, files }), () => {
              void router.navigate({ to: "/expenses", search: { year: data.taxYear } });
            })
          }
          className="grid gap-4 sm:grid-cols-2"
        >
          <Field label="Date paid">
            <input type="date" name="date" required className={inputClass} defaultValue={`${data.taxYear}-01-01`} />
          </Field>
          <Field label="Paid to">
            <input name="vendor" required placeholder="Subcontractor name" className={inputClass} />
          </Field>
          <Field label="Amount (₦)">
            <input name="amountNaira" required inputMode="decimal" placeholder="75000" className={inputClass} />
          </Field>
          <Field label="Category">
            <select name="category" className={inputClass} defaultValue={presetLink ? "subcontractor" : "other"}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>

          <div className="sm:col-span-2">
            <Field
              label="Against which job?"
              hint="Link it to a payout when the cost was incurred to earn that specific job. Leave unlinked for general running costs — both are deductible, the link just makes the trail obvious."
            >
              <select name="incomeId" className={inputClass} defaultValue={presetLink ?? "none"}>
                <option value="none">Not linked — general business overhead</option>
                {dropdownOptions.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.date} · {i.client} · gross {(i.grossAmount / 100).toLocaleString("en-NG")}
                    {i.taxYear !== data.taxYear ? ` · ${i.taxYear} job` : ""}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="sm:col-span-2">
            <Field label="Description">
              <input name="description" placeholder="Frontend work on the Acme job" className={inputClass} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Receipt" hint="Images preferred. PDFs are converted to images automatically.">
              <input type="file" name="files" multiple accept="image/*,application/pdf" className={inputClass} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <button className={buttonClass}>Add expense</button>
          </div>
        </form>
      </Card>

      <Card
        title="Linked to a job (cost of sale)"
        right={<Money kobo={linked.reduce((s, r) => s + r.amount, 0)} className="text-sm font-semibold" />}
      >
        {linked.length === 0 ? <Empty>No job-linked costs yet.</Empty> : (
          <ExpenseList
            rows={linked}
            taxYear={data.taxYear}
            labelFor={(r) => labelForLink(r.incomeId) ?? r.category}
            onChanged={() => router.invalidate()}
          />
        )}
      </Card>

      <Card
        title="General overheads"
        right={<Money kobo={overhead.reduce((s, r) => s + r.amount, 0)} className="text-sm font-semibold" />}
      >
        {overhead.length === 0 ? <Empty>No overheads yet.</Empty> : (
          <ExpenseList
            rows={overhead}
            taxYear={data.taxYear}
            labelFor={(r) => r.category}
            onChanged={() => router.invalidate()}
          />
        )}
      </Card>
    </div>
  );
}

function ExpenseList({
  rows,
  taxYear,
  labelFor,
  onChanged,
}: {
  rows: Expense[];
  taxYear: number;
  labelFor: (r: Expense) => string;
  onChanged: () => void;
}) {
  return (
    <ul className="divide-y divide-neutral-100">
      {rows.map((r) => (
        <li key={r.id} className="flex items-baseline justify-between gap-3 py-2.5">
          <div>
            <p className="text-sm font-medium">{r.vendor}</p>
            <p className="text-xs text-neutral-500">
              {r.date} · {labelFor(r)}{r.description ? ` · ${r.description}` : ""}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Money kobo={r.amount} className="text-sm" />
            <Link to="/expenses/$id/edit" params={{ id: String(r.id) }} search={{ year: taxYear }} className="text-xs text-neutral-500 hover:text-neutral-900">
              edit
            </Link>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runMutation(() => api.call("deleteExpense", { params: { id: r.id } })).then(onChanged);
              }}
            >
              <button className="text-xs text-neutral-400 hover:text-red-600">delete</button>
            </form>
          </div>
        </li>
      ))}
    </ul>
  );
}
