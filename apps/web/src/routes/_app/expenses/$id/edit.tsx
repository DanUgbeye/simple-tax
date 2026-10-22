import { createFileRoute, useRouter } from "@tanstack/react-router";
import { api } from "../../../../api";
import { Card, Field, inputClass, buttonClass } from "../../../../ui";
import { useFormSubmit } from "../../../../forms";
import { AttachmentEditor, loadAttachments } from "../../../../attachments-editor";

export const CATEGORIES = [
  "subcontractor", "materials", "software", "equipment",
  "travel", "internet & phone", "professional fees", "bank charges", "other",
] as const;

export const Route = createFileRoute("/_app/expenses/$id/edit")({
  validateSearch: (search: Record<string, unknown>) => {
    const s: { year?: number } = {};
    if (search.year != null) s.year = Number(search.year);
    return s;
  },
  loader: async ({ params }) => {
    const id = Number(params.id);
    const [row, attachments] = await Promise.all([
      api.call("getExpense", { params: { id } }),
      loadAttachments({ expenseId: id }),
    ]);
    // The "against which job?" dropdown always includes the currently-linked
    // job even when it belongs to another year — without that the stored link
    // has no matching <option>, the select falls back to "none", and saving
    // silently destroys the link.
    const options = await api.call("listLinkOptions", {
      params: { year: row.taxYear },
      query: { keepLinkedId: row.incomeId ?? undefined },
    });
    return { row, attachments, options };
  },
  component: EditExpense,
});

function EditExpense() {
  const { row, attachments, options } = Route.useLoaderData();
  const router = useRouter();
  const submit = useFormSubmit();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Edit expense — {row.vendor}</h1>

      <Card>
        <form
          onSubmit={(e) =>
            submit(e, (fields, files) => api.call("updateExpense", {
              params: { id: row.id },
              fields: fields as never,
              files,
            }), () => router.navigate({ to: "/expenses", search: { year: row.taxYear } }))
          }
          className="grid gap-4 sm:grid-cols-2"
        >
          <Field label="Date paid">
            <input type="date" name="date" required className={inputClass} defaultValue={row.date} />
          </Field>
          <Field label="Paid to">
            <input name="vendor" required placeholder="Subcontractor name" className={inputClass} defaultValue={row.vendor} />
          </Field>
          <Field label="Amount (₦)">
            <input name="amountNaira" required inputMode="decimal" className={inputClass} defaultValue={row.amount / 100} />
          </Field>
          <Field label="Category">
            <select name="category" className={inputClass} defaultValue={row.category}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>

          <div className="sm:col-span-2">
            <Field
              label="Against which job?"
              hint="Link it to a payout when the cost was incurred to earn that specific job. Leave unlinked for general running costs — both are deductible, the link just makes the trail obvious."
            >
              <select name="incomeId" className={inputClass} defaultValue={row.incomeId === null ? "none" : String(row.incomeId)}>
                <option value="none">Not linked — general business overhead</option>
                {options.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.date} · {i.client} · gross {(i.grossAmount / 100).toLocaleString("en-NG")}
                    {i.taxYear !== row.taxYear ? ` · ${i.taxYear} job` : ""}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="sm:col-span-2">
            <Field label="Description">
              <input name="description" placeholder="Frontend work on the Acme job" className={inputClass} defaultValue={row.description ?? ""} />
            </Field>
          </div>

          <AttachmentEditor
            attachments={attachments}
            onChanged={() => router.invalidate()}
          />

          <div className="sm:col-span-2">
            <Field label="Add more receipts" hint="Images preferred. PDFs are converted to images automatically.">
              <input type="file" name="files" multiple accept="image/*,application/pdf" className={inputClass} />
            </Field>
          </div>
          <div className="flex gap-3 sm:col-span-2">
            <button className={buttonClass}>Save changes</button>
          </div>
        </form>
      </Card>
    </div>
  );
}
