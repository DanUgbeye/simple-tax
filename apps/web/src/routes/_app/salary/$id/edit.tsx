import { createFileRoute, useRouter } from "@tanstack/react-router";
import { api } from "../../../../api";
import { Card, Field, inputClass, buttonClass } from "../../../../ui";
import { useFormSubmit } from "../../../../forms";
import { AttachmentEditor, loadAttachments } from "../../../../attachments-editor";

export const Route = createFileRoute("/_app/salary/$id/edit")({
  validateSearch: (search: Record<string, unknown>) => {
    const s: { year?: number } = {};
    if (search.year != null) s.year = Number(search.year);
    return s;
  },
  loader: async ({ params }) => {
    const id = Number(params.id);
    const [row, attachments] = await Promise.all([
      api.call("getSalary", { params: { id } }),
      loadAttachments({ employmentId: id }),
    ]);
    return { row, attachments };
  },
  component: EditSalary,
});

function EditSalary() {
  const { row, attachments } = Route.useLoaderData();
  const router = useRouter();
  const submit = useFormSubmit();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Edit salary — {row.employer}</h1>

      <Card>
        <form
          onSubmit={(e) =>
            submit(e, (fields, files) => api.call("updateSalary", {
              params: { id: row.id },
              fields: fields as never,
              files,
            }), () => router.navigate({ to: "/salary", search: { year: row.taxYear } }))
          }
          className="grid gap-4 sm:grid-cols-3"
        >
          <Field label="Tax year">
            <input type="number" name="taxYear" required min={2000} max={2100} className={inputClass} defaultValue={row.taxYear} />
          </Field>
          <Field label="Employer">
            <input name="employer" required placeholder="Company Ltd" className={inputClass} defaultValue={row.employer} />
          </Field>
          <Field label="Period" hint="e.g. Jan 2026, or FY2026">
            <input name="periodLabel" required placeholder="FY2026" className={inputClass} defaultValue={row.periodLabel} />
          </Field>
          <Field label="Gross pay (₦)">
            <input name="grossPayNaira" required inputMode="decimal" className={inputClass} defaultValue={row.grossPay / 100} />
          </Field>
          <Field label="PAYE deducted (₦)" hint="From your payslip">
            <input name="payeDeductedNaira" inputMode="decimal" className={inputClass} defaultValue={row.payeDeducted / 100} />
          </Field>
          <Field label="Pension (₦)" hint="Your own contribution">
            <input name="pensionNaira" inputMode="decimal" className={inputClass} defaultValue={row.pension / 100} />
          </Field>
          <Field label="NHF (₦)">
            <input name="nhfNaira" inputMode="decimal" className={inputClass} defaultValue={row.nhf / 100} />
          </Field>
          <Field label="NHIS (₦)">
            <input name="nhisNaira" inputMode="decimal" className={inputClass} defaultValue={row.nhis / 100} />
          </Field>
          <div className="sm:col-span-3">
            <Field label="Notes">
              <input name="notes" className={inputClass} defaultValue={row.notes ?? ""} />
            </Field>
          </div>

          <AttachmentEditor
            attachments={attachments}
            onChanged={() => router.invalidate()}
          />

          <div className="sm:col-span-3">
            <Field label="Add more payslips" hint="Images preferred. PDFs are converted to images automatically.">
              <input type="file" name="files" multiple accept="image/*,application/pdf" className={inputClass} />
            </Field>
          </div>
          <div className="flex gap-3 sm:col-span-3">
            <button className={buttonClass}>Save changes</button>
          </div>
        </form>
      </Card>
    </div>
  );
}
