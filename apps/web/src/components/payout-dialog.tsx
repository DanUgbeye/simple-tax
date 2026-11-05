import { useEffect, useId, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import type { Income, IncomeSource } from "@simple-tax/core";
import { toast } from "sonner";
import { api } from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppIcon } from "./app-icon";
import { DialogActions, FormDialog, FormField, SelectField, useCurrencySymbol } from "./kit";
import { PendingFiles } from "./receipts";
import { errorMessage, formFields, longDate } from "@/lib/format";

/**
 * Record a payout / Edit payout (board row 04 modals), into a freelance
 * source. Editing can move the payout to another freelance source; its linked
 * expenses move with it.
 */
export function PayoutDialog({
  open,
  onOpenChange,
  taxYear,
  sourceId,
  sources,
  payout,
  onDelete,
  onManageReceipts,
  focusField,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  taxYear: number;
  sourceId: number;
  sources: IncomeSource[];
  payout?: Income;
  onDelete?: () => void;
  onManageReceipts?: () => void;
  /** Open with this field focused (Flow 12: resolve a missing amount). */
  focusField?: string;
}) {
  const router = useRouter();
  const formId = useId();
  const symbol = useCurrencySymbol();
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [target, setTarget] = useState(String(sourceId));
  useEffect(() => {
    if (open) {
      setFiles([]);
      setTarget(String(payout?.sourceId ?? sourceId));
    }
  }, [open, payout, sourceId]);
  const choices = sources.filter((x) => x.type === "freelance" && (!x.archived || String(x.id) === target));

  const today = new Date().toISOString().slice(0, 10);
  const defaultDate = payout?.date ?? (today.startsWith(String(taxYear)) ? today : `${taxYear}-01-01`);

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      autoFocusName={focusField}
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
          const fields: Record<string, string> = { ...formFields(e.currentTarget, ["grossAmountNaira", "whtDeductedNaira"]), sourceId: target };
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
        {payout && choices.length > 1 && (
          <SelectField
            label="Income source"
            required
            value={target}
            onValueChange={setTarget}
            options={choices.map((x) => ({ value: String(x.id), label: x.name }))}
          />
        )}
        {payout && target !== String(payout.sourceId) && (
          <p className="rounded-md bg-action-tint px-3 py-2 text-caption text-action">Its linked expenses move to the new source too.</p>
        )}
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
