import { useEffect, useId, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import type { Income } from "@simple-tax/core";
import { toast } from "sonner";
import { api } from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppIcon } from "./app-icon";
import { DialogActions, FormDialog, FormField, useCurrencySymbol } from "./kit";
import { PendingFiles } from "./receipts";
import { errorMessage, formFields, longDate } from "@/lib/format";

/** Record a payout / Edit payout (board row 04 modals). */
export function PayoutDialog({
  open,
  onOpenChange,
  taxYear,
  payout,
  onDelete,
  onManageReceipts,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  taxYear: number;
  payout?: Income;
  onDelete?: () => void;
  onManageReceipts?: () => void;
}) {
  const router = useRouter();
  const formId = useId();
  const symbol = useCurrencySymbol();
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setFiles([]);
  }, [open]);

  const today = new Date().toISOString().slice(0, 10);
  const defaultDate = payout?.date ?? (today.startsWith(String(taxYear)) ? today : `${taxYear}-01-01`);

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={payout ? "Edit payout" : "Record a payout"}
      subtitle={payout ? `${payout.client} · ${longDate(payout.date)}` : undefined}
      footer={
        <DialogActions
          form={formId}
          busy={busy}
          submitLabel={payout ? "Save changes" : "Save payout"}
          onCancel={() => onOpenChange(false)}
          onDelete={onDelete}
        />
      }
    >
      <form
        id={formId}
        className="flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const fields = formFields(e.currentTarget, ["grossAmountNaira", "whtDeductedNaira"]);
          setBusy(true);
          try {
            if (payout) {
              await api.call("updateIncome", { params: { id: payout.id }, fields: fields as never });
            } else {
              await api.call("createIncome", { fields: fields as never, files });
            }
            await router.invalidate();
            onOpenChange(false);
            toast.success(payout ? "Payout updated" : "Payout saved", {
              description: `${String(fields.client)} · ${longDate(String(fields.date))}`,
            });
          } catch (err) {
            toast.error("Couldn’t save payout", { description: errorMessage(err) });
          } finally {
            setBusy(false);
          }
        }}
      >
        <FormField label="Date received" required>
          <Input type="date" name="date" required defaultValue={defaultDate} />
        </FormField>
        <FormField label="Client" required>
          <Input name="client" required placeholder="Studio North" defaultValue={payout?.client} />
        </FormField>
        <FormField label={`Gross amount (${symbol})`} required hint="The full amount that hit your account.">
          <Input name="grossAmountNaira" required inputMode="decimal" placeholder="600,000.00" defaultValue={payout ? payout.grossAmount / 100 : undefined} />
        </FormField>
        <FormField label={`Withholding tax (${symbol})`} optional>
          <Input name="whtDeductedNaira" inputMode="decimal" placeholder="0.00" defaultValue={payout ? payout.whtDeducted / 100 : undefined} />
        </FormField>
        <FormField label="Description" optional>
          <Input name="description" placeholder="Website implementation" defaultValue={payout?.description ?? ""} />
        </FormField>
        {payout ? (
          onManageReceipts && (
            <Button type="button" variant="outline" onClick={onManageReceipts}>
              <AppIcon name="file-text" />
              Manage receipts
            </Button>
          )
        ) : (
          <PendingFiles files={files} onChange={setFiles} />
        )}
      </form>
    </FormDialog>
  );
}
