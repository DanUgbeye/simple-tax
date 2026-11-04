import { useEffect, useId, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { ExpenseCategories, type Expense } from "@simple-tax/core";
import { toast } from "sonner";
import { api } from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AppIcon } from "./app-icon";
import { DialogActions, FormDialog, FormField, SelectField, useCurrencySymbol } from "./kit";
import { PendingFiles } from "./receipts";
import { errorMessage, longDate } from "@/lib/format";
import { CATEGORY_LABEL, type PayoutOption } from "@/lib/records";

const NONE = "none";

/** Record an expense / Edit expense (board row 06 modals). */
export function ExpenseDialog({
  open,
  onOpenChange,
  taxYear,
  expense,
  payouts,
  presetPayoutId,
  onDelete,
  onManageReceipts,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  taxYear: number;
  expense?: Expense;
  payouts: PayoutOption[];
  presetPayoutId?: number;
  onDelete?: () => void;
  onManageReceipts?: () => void;
}) {
  const router = useRouter();
  const formId = useId();
  const symbol = useCurrencySymbol();
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState("");
  const [link, setLink] = useState(NONE);
  const [category, setCategory] = useState("other");

  useEffect(() => {
    if (!open) return;
    setFiles([]);
    setDate(expense?.date ?? (today.startsWith(String(taxYear)) ? today : `${taxYear}-01-01`));
    setLink(expense?.incomeId != null ? String(expense.incomeId) : presetPayoutId != null ? String(presetPayoutId) : NONE);
    setCategory(expense?.category ?? "other");
  }, [open, expense, presetPayoutId, taxYear, today]);

  const options = [...payouts].sort((a, b) => b.date.localeCompare(a.date));
  const deductedIn = date.slice(0, 4);
  const linkedPayout = payouts.find((p) => String(p.id) === link);

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={expense ? "Edit expense" : "Record an expense"}
      subtitle={expense ? `${expense.description ?? expense.vendor} · ${longDate(expense.date)}` : undefined}
      footer={
        <DialogActions
          form={formId}
          busy={busy}
          submitLabel={expense ? "Save changes" : "Save expense"}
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
          const form = new FormData(e.currentTarget);
          const fields: Record<string, string> = {
            date,
            description: String(form.get("description") ?? ""),
            vendor: String(form.get("vendor") ?? ""),
            amountNaira: String(form.get("amountNaira") ?? "").replace(/[,\s]/g, ""),
            category,
          };
          if (link !== NONE) fields.incomeId = link;
          setBusy(true);
          try {
            if (expense) await api.call("updateExpense", { params: { id: expense.id }, fields: fields as never });
            else await api.call("createExpense", { fields: fields as never, files });
            await router.invalidate();
            onOpenChange(false);
            toast.success(expense ? "Expense updated" : "Expense saved", {
              description: `${fields.description || fields.vendor} · ${longDate(date)}`,
            });
          } catch (err) {
            toast.error("Couldn’t save expense", { description: errorMessage(err) });
          } finally {
            setBusy(false);
          }
        }}
      >
        <FormField label="Date" required hint={deductedIn ? `Deducted in ${deductedIn}, the year it was paid.` : undefined}>
          <Input type="date" name="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </FormField>
        <FormField label="Description" required>
          <Input name="description" required placeholder="Domain + hosting" defaultValue={expense?.description ?? ""} />
        </FormField>
        <FormField label="Paid to" required>
          <Input name="vendor" required placeholder="Namecheap" defaultValue={expense?.vendor} />
        </FormField>
        <FormField label={`Amount (${symbol})`} required>
          <Input name="amountNaira" required inputMode="decimal" placeholder="18,000.00" defaultValue={expense ? expense.amount / 100 : undefined} />
        </FormField>
        <SelectField
          label="Category"
          value={category}
          onValueChange={setCategory}
          options={ExpenseCategories.map((c) => ({ value: c, label: CATEGORY_LABEL[c] ?? c }))}
        />
        <SelectField
          label="Linked to payout"
          value={link}
          onValueChange={setLink}
          options={[
            { value: NONE, label: "Not linked · overhead" },
            ...options.map((p) => ({ value: String(p.id), label: `${p.client} · ${longDate(p.date)}` })),
          ]}
        />
        {linkedPayout && linkedPayout.taxYear !== Number(deductedIn) && (
          <p className="rounded-md bg-action-tint px-3 py-2 text-caption text-action">
            Cross-year: the payout is in {linkedPayout.taxYear}; this cost is deducted in {deductedIn}.
          </p>
        )}
        {expense ? (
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
