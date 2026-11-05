import { useEffect, useId, useState } from "react";
import { useNavigate, useRouter } from "@tanstack/react-router";
import type { IncomeSource, SourceType } from "@simple-tax/core";
import { toast } from "sonner";
import { api } from "@/api";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { AppIcon } from "./app-icon";
import { DialogActions, FormDialog, FormField, SelectField } from "./kit";
import { errorMessage } from "@/lib/format";
import { EMPLOYMENT_TYPE_LABEL, SOURCE_ICON, SOURCE_TYPE_LABEL } from "@/lib/records";

/**
 * Add income source / Edit source (board row 10 "Add income source dialog").
 * The type is chosen once: payslips belong to salaried sources and payouts to
 * freelance ones, so it can't change after records point at it.
 */
export function SourceDialog({
  open,
  onOpenChange,
  source,
  taxYear,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  source?: IncomeSource;
  taxYear: number;
}) {
  const router = useRouter();
  const navigate = useNavigate();
  const formId = useId();
  const [type, setType] = useState<SourceType>("freelance");
  const [employmentType, setEmploymentType] = useState("full-time");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setType(source?.type ?? "freelance");
    setEmploymentType(source?.employmentType ?? "full-time");
  }, [open, source]);

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={source ? "Edit source" : "Add income source"}
      subtitle={source ? `${source.name} · ${SOURCE_TYPE_LABEL[source.type]}` : undefined}
      footer={
        <DialogActions form={formId} busy={busy} submitLabel={source ? "Save changes" : "Save source"} onCancel={() => onOpenChange(false)} />
      }
    >
      <form
        id={formId}
        className="flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          const text = (k: string) => String(form.get(k) ?? "").trim() || null;
          const body = {
            name: String(form.get("name") ?? "").trim(),
            employer: type === "salaried" ? text("employer") : null,
            businessName: type === "freelance" ? text("businessName") : null,
            employmentType: type === "salaried" ? (employmentType as IncomeSource["employmentType"]) : null,
            notes: text("notes"),
          };
          setBusy(true);
          try {
            const saved = source
              ? await api.call("updateSource", { params: { id: source.id }, body })
              : await api.call("createSource", { body: { ...body, type } });
            onOpenChange(false);
            toast.success(source ? "Source updated" : "Income source added", { description: saved.name });
            if (source) await router.invalidate();
            else await navigate({ to: "/sources/$id", params: { id: String(saved.id) }, search: { year: taxYear } });
          } catch (err) {
            toast.error("Couldn’t save source", { description: errorMessage(err) });
          } finally {
            setBusy(false);
          }
        }}
      >
        {!source && (
          <div className="flex flex-col gap-1.5">
            <span className="text-caption font-medium text-ink">Type *</span>
            <div role="radiogroup" aria-label="Type" className="grid grid-cols-2 gap-1 rounded-md bg-wash p-1">
              {(["salaried", "freelance"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={type === t}
                  onClick={() => setType(t)}
                  className={cn(
                    "flex h-9 items-center justify-center gap-2 rounded-[5px] text-control font-medium",
                    type === t ? "border border-rule bg-paper text-action shadow-xs" : "text-muted-foreground hover:text-ink",
                  )}
                >
                  <AppIcon name={SOURCE_ICON[t]!} />
                  {SOURCE_TYPE_LABEL[t]}
                </button>
              ))}
            </div>
            <span className="text-caption text-muted-foreground">
              Freelance: payouts and deductible job costs. Salaried: payslips, PAYE and tracked (non-deductible) costs.
            </span>
          </div>
        )}
        <FormField label="Source name" required>
          <Input name="name" required maxLength={80} placeholder={type === "salaried" ? "Kora Labs" : "A.O. Studio"} defaultValue={source?.name} />
        </FormField>
        {type === "salaried" ? (
          <>
            <FormField label="Employer" optional hint="As it appears on your payslips. Defaults to the source name.">
              <Input name="employer" maxLength={80} placeholder="Kora Labs Ltd" defaultValue={source?.employer ?? ""} />
            </FormField>
            <SelectField
              label="Employment type"
              required
              value={employmentType}
              onValueChange={setEmploymentType}
              options={Object.entries(EMPLOYMENT_TYPE_LABEL).map(([value, label]) => ({ value, label }))}
            />
          </>
        ) : (
          <FormField label="Business name" optional>
            <Input name="businessName" maxLength={80} placeholder="A.O. Studio Ltd" defaultValue={source?.businessName ?? ""} />
          </FormField>
        )}
        <FormField label="What it is" optional>
          <Input name="notes" maxLength={500} placeholder={type === "salaried" ? "Product designer" : "Brand and web design"} defaultValue={source?.notes ?? ""} />
        </FormField>
      </form>
    </FormDialog>
  );
}
