import { createFileRoute, useRouter } from "@tanstack/react-router";
import { api } from "../../../../api";
import { Card, Field, inputClass, buttonClass } from "../../../../ui";
import { useFormSubmit } from "../../../../forms";
import { AttachmentEditor, loadAttachments } from "../../../../attachments-editor";

export const Route = createFileRoute("/_app/income/$id/edit")({
  validateSearch: (search: Record<string, unknown>) => {
    const s: { year?: number } = {};
    if (search.year != null) s.year = Number(search.year);
    return s;
  },
  loader: async ({ params }) => {
    const [row, attachments] = await Promise.all([
      api.call("getIncome", { params: { id: Number(params.id) } }),
      loadAttachments({ incomeId: Number(params.id) }),
    ]);
    return { row, attachments };
  },
  component: EditIncome,
});

function EditIncome() {
  const { row, attachments } = Route.useLoaderData();
  const router = useRouter();
  const submit = useFormSubmit();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Edit income — {row.client}</h1>

      <Card>
        <form
          onSubmit={(e) =>
            submit(e, (fields, files) => api.call("updateIncome", {
              params: { id: row.id },
              fields: fields as never,
              files,
            }), () => router.navigate({ to: "/income", search: { year: row.taxYear } }))
          }
          className="grid gap-4 sm:grid-cols-2"
        >
          <Field label="Date received">
            <input type="date" name="date" required className={inputClass} defaultValue={row.date} />
          </Field>
          <Field label="Client">
            <input name="client" required placeholder="Acme Ltd" className={inputClass} defaultValue={row.client} />
          </Field>
          <Field label="Gross amount (₦)" hint="The full amount that hit your account — before anything you paid out.">
            <input name="grossAmountNaira" required inputMode="decimal" className={inputClass} defaultValue={row.grossAmount / 100} />
          </Field>
          <Field label="Withholding tax deducted (₦)" hint="If the client withheld WHT, put it here. It counts as tax already paid.">
            <input name="whtDeductedNaira" inputMode="decimal" className={inputClass} defaultValue={row.whtDeducted / 100} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Description">
              <input name="description" placeholder="Landing page build" className={inputClass} defaultValue={row.description ?? ""} />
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
