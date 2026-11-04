import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import type { Employment } from "@simple-tax/core";
import { toast } from "sonner";
import { api } from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppIcon } from "./app-icon";
import { DialogActions, FormDialog, FormField, SelectField, useCurrencySymbol } from "./kit";
import { EMPLOYMENT_TYPE_LABEL } from "@/lib/records";
import { PendingFiles } from "./receipts";
import { errorMessage, formFields } from "@/lib/format";

const AMOUNTS = ["grossPayNaira", "payeDeductedNaira", "pensionNaira", "nhfNaira", "nhisNaira"];

/** Add payslip / Edit payslip (board row 07), with the duplicate check. */
export function PayslipDialog({
  open,
  onOpenChange,
  taxYear,
  payslip,
  existing,
  onDelete,
  onManageReceipts,
  onViewExisting,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  taxYear: number;
  payslip?: Employment;
  existing: Employment[];
  onDelete?: () => void;
  onManageReceipts?: () => void;
  onViewExisting?: (row: Employment) => void;
}) {
  const router = useRouter();
  const formId = useId();
  const symbol = useCurrencySymbol();
  const formRef = useRef<HTMLFormElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [duplicate, setDuplicate] = useState<Employment | null>(null);
  const [employmentType, setEmploymentType] = useState<string>("full-time");
  useEffect(() => {
    if (open) {
      setFiles([]);
      setDuplicate(null);
      setEmploymentType(payslip?.employmentType ?? "full-time");
    }
  }, [open, payslip]);

  async function save(force = false) {
    const form = formRef.current;
    if (!form || !form.reportValidity()) return;
    const fields: Record<string, string> = { ...formFields(form, AMOUNTS), employmentType, taxYear: String(payslip?.taxYear ?? taxYear) };
    if (!payslip && !force) {
      const key = (s: string) => s.trim().toLowerCase();
      const dup = existing.find((r) => key(r.employer) === key(fields.employer ?? "") && key(r.periodLabel) === key(fields.periodLabel ?? ""));
      if (dup) {
        setDuplicate(dup);
        return;
      }
    }
    setBusy(true);
    try {
      if (payslip) await api.call("updateSalary", { params: { id: payslip.id }, fields: fields as never });
      else await api.call("createSalary", { fields: fields as never, files });
      await router.invalidate();
      setDuplicate(null);
      onOpenChange(false);
      toast.success(payslip ? "Payslip updated" : "Payslip saved", { description: `${fields.periodLabel} · ${fields.employer}` });
    } catch (err) {
      toast.error("Couldn’t save payslip", { description: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <FormDialog
        open={open}
        onOpenChange={onOpenChange}
        title={payslip ? "Edit payslip" : "Add payslip"}
        subtitle={payslip ? `${payslip.periodLabel} · ${payslip.employer}` : undefined}
        footer={
          <DialogActions
            form={formId}
            busy={busy}
            submitLabel={payslip ? "Save changes" : "Save payslip"}
            onCancel={() => onOpenChange(false)}
            onDelete={onDelete}
          />
        }
      >
        <form
          id={formId}
          ref={formRef}
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <FormField label="Period" required hint="A month like “Apr 2026”, or “Full year” for annual figures.">
            <Input name="periodLabel" required placeholder={`Apr ${taxYear}`} defaultValue={payslip?.periodLabel} />
          </FormField>
          <FormField label="Employer" required>
            <Input name="employer" required placeholder="Kora Labs" defaultValue={payslip?.employer} />
          </FormField>
          <SelectField
            label="Employment type"
            required
            value={employmentType}
            onValueChange={setEmploymentType}
            options={Object.entries(EMPLOYMENT_TYPE_LABEL).map(([value, label]) => ({ value, label }))}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label={`Gross pay (${symbol})`} required>
              <Input name="grossPayNaira" required inputMode="decimal" placeholder="650,000.00" defaultValue={payslip ? payslip.grossPay / 100 : undefined} />
            </FormField>
            <FormField label={`PAYE withheld (${symbol})`} required>
              <Input name="payeDeductedNaira" required inputMode="decimal" placeholder="52,000.00" defaultValue={payslip ? payslip.payeDeducted / 100 : undefined} />
            </FormField>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <FormField label="Pension">
              <Input name="pensionNaira" inputMode="decimal" placeholder="0.00" defaultValue={payslip ? payslip.pension / 100 : undefined} />
            </FormField>
            <FormField label="NHF">
              <Input name="nhfNaira" inputMode="decimal" placeholder="0.00" defaultValue={payslip ? payslip.nhf / 100 : undefined} />
            </FormField>
            <FormField label="NHIS">
              <Input name="nhisNaira" inputMode="decimal" placeholder="0.00" defaultValue={payslip ? payslip.nhis / 100 : undefined} />
            </FormField>
          </div>
          <p className="-mt-1 text-caption text-muted-foreground">Your own pension, NHF and NHIS contributions · Optional. They reduce taxable income.</p>
          <FormField label="Notes" optional>
            <Input name="notes" placeholder="—" defaultValue={payslip?.notes ?? ""} />
          </FormField>
          {payslip ? (
            onManageReceipts && (
              <Button type="button" variant="outline" onClick={onManageReceipts}>
                <AppIcon name="file-text" />
                Manage payslip files
              </Button>
            )
          ) : (
            <PendingFiles files={files} onChange={setFiles} />
          )}
        </form>
      </FormDialog>

      <FormDialog
        open={duplicate !== null}
        onOpenChange={(o) => !o && setDuplicate(null)}
        title="Review existing payslip"
        subtitle={duplicate ? `${duplicate.employer} · ${duplicate.periodLabel}` : undefined}
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" className="px-3" onClick={() => setDuplicate(null)}>
              Keep editing
            </Button>
            <Button variant="outline" className="px-3" disabled={busy} onClick={() => void save(true)}>
              Save another payslip
            </Button>
          </div>
        }
      >
        <p className="text-body text-muted-foreground">A payslip already exists for this employer and period. Review it before adding another.</p>
        {onViewExisting && duplicate && (
          <Button
            onClick={() => {
              const d = duplicate;
              setDuplicate(null);
              onOpenChange(false);
              onViewExisting(d);
            }}
          >
            View existing payslip
          </Button>
        )}
      </FormDialog>
    </>
  );
}
