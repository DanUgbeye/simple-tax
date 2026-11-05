import { useEffect, useId, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { ExpenseCategories, type Expense, type IncomeSource } from "@simple-tax/core";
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

/**
 * Record an expense / Edit expense (board row 06 modals). Every expense
 * belongs to an income source; only a freelance source's are deductible, and
 * the linked payout must be one of that source's.
 */
export function ExpenseDialog({
  open,
  onOpenChange,
  taxYear,
  expense,
  payouts,
  sources,
  presetSourceId,
  presetPayoutId,
  onDelete,
  onManageReceipts,
  focusField,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  taxYear: number;
  expense?: Expense;
  payouts: PayoutOption[];
  sources: IncomeSource[];
  presetSourceId?: number;
  presetPayoutId?: number;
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
  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState("");
  const [link, setLink] = useState(NONE);
  const [sourceId, setSourceId] = useState("");
  const [sourceError, setSourceError] = useState<string | undefined>();
  const [category, setCategory] = useState("other");

  useEffect(() => {
    if (!open) return;
    setFiles([]);
    setDate(expense?.date ?? (today.startsWith(String(taxYear)) ? today : `${taxYear}-01-01`));
    setLink(expense?.incomeId != null ? String(expense.incomeId) : presetPayoutId != null ? String(presetPayoutId) : NONE);
    const fromPayout = presetPayoutId != null ? payouts.find((p) => p.id === presetPayoutId)?.sourceId : undefined;
    const active = sources.filter((x) => !x.archived);
    const only = active.length === 1 ? active[0]!.id : undefined;
    const initial = expense?.sourceId ?? fromPayout ?? presetSourceId ?? only;
    setSourceId(initial != null ? String(initial) : "");
    setSourceError(undefined);
    setCategory(expense?.category ?? "other");
  }, [open, expense, presetPayoutId, presetSourceId, payouts, sources, taxYear, today]);

  const source = sources.find((x) => String(x.id) === sourceId);
  const choices = sources.filter((x) => !x.archived || String(x.id) === sourceId);
  const options = payouts.filter((p) => String(p.sourceId) === sourceId).sort((a, b) => b.date.localeCompare(a.date));
  const deductedIn = date.slice(0, 4);
  const linkedPayout = payouts.find((p) => String(p.id) === link);

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      autoFocusName={focusField}
      title={expense ? "Edit expense" : "Record an expense"}
      subtitle={expense ? `${expense.description} · ${longDate(expense.date)}` : undefined}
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
          if (!sourceId) {
            setSourceError("Choose the income source this cost belongs to.");
            return;
          }
          const form = new FormData(e.currentTarget);
          const fields: Record<string, string> = {
            date,
            description: String(form.get("description") ?? ""),
            vendor: String(form.get("vendor") ?? ""),
            amountNaira: String(form.get("amountNaira") ?? "").replace(/[,\s]/g, ""),
            category,
          };
          fields.sourceId = sourceId;
          if (link !== NONE && source?.type === "freelance") fields.incomeId = link;
          setBusy(true);
          try {
            if (expense) await api.call("updateExpense", { params: { id: expense.id }, fields: fields as never });
            else await api.call("createExpense", { fields: fields as never, files });
            await router.invalidate();
            onOpenChange(false);
            toast.success(expense ? "Expense updated" : "Expense saved", {
              description: `${fields.description} · ${longDate(date)}`,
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
        <FormField label="Paid to" optional>
          <Input name="vendor" placeholder="Namecheap" defaultValue={expense?.vendor ?? ""} />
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
          label="Income source"
          required
          value={sourceId}
          placeholder="Choose a source"
          error={sourceError}
          onValueChange={(v) => {
            setSourceId(v);
            setSourceError(undefined);
            setLink(NONE);
          }}
          options={choices.map((x) => ({ value: String(x.id), label: `${x.name} · ${x.type === "salaried" ? "Salaried" : "Freelance"}` }))}
        />
        {source?.type === "salaried" ? (
          <p className="rounded-md bg-warning-tint px-3 py-2 text-caption text-warning">
            Not deductible. Employees can’t deduct work costs; this counts in {source.name}’s net but never reduces your tax.
          </p>
        ) : (
          source && (
            <SelectField
              label="Linked to payout"
              optional
              value={link}
              onValueChange={setLink}
              hint={`Only ${source.name}’s payouts are listed.`}
              options={[
                { value: NONE, label: "Not linked · overhead" },
                ...options.map((p) => ({ value: String(p.id), label: `${p.client} · ${longDate(p.date)}` })),
              ]}
            />
          )
        )}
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
