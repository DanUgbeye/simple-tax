import { useId, useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { getConfig, hasConfig } from "@simple-tax/core";
import { toast } from "sonner";
import { api } from "@/api";
import { AppIcon } from "@/components/app-icon";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ActionsDialog,
  BorderedTable,
  ConfirmDelete,
  DialogActions,
  EmptyState,
  Footnote,
  FormDialog,
  FormField,
  MobileRow,
  RowAction,
  SelectField,
  SummaryBand,
  TableHead,
  TableRow,
  TableSection,
  YearSelect,
  useCurrencySymbol,
  useMoney,
} from "@/components/kit";
import { errorMessage, plural } from "@/lib/format";

export const Route = createFileRoute("/_app/reliefs")({
  validateSearch: (search: Record<string, unknown>) => {
    const s: { year?: number } = {};
    if (search.year != null) s.year = Number(search.year);
    return s;
  },
  loaderDeps: ({ search: { year } }) => ({ year }),
  loader: async ({ deps }) => {
    const { years } = await api.call("listYears");
    const taxYear = deps.year ?? years[0]!;
    const summary = await api.call("getSummary", { params: { year: taxYear } });
    const cfg = hasConfig(taxYear) ? getConfig(taxYear) : null;
    return { years, taxYear, summary, cfg };
  },
  component: ReliefsPage,
});

/** Reliefs the user enters directly (stored per year in year settings). */
type EditableType = "rent" | "life";
type Relief = {
  key: string;
  type: string;
  detail: string;
  amount: number;
  editable?: { type: EditableType; entered: number };
};

const COLUMNS = "minmax(0,1fr) minmax(0,1.2fr) 140px 150px";
const COLUMNS_MD = "minmax(0,1fr) minmax(0,1fr) 120px 72px";
const TYPE_LABEL: Record<EditableType, string> = { rent: "Rent relief", life: "Life assurance premium" };

type Modal = { kind: "add" } | { kind: "edit"; relief: Relief } | { kind: "delete"; relief: Relief } | { kind: "actions"; relief: Relief } | null;

function ReliefsPage() {
  const { years, taxYear, summary, cfg } = Route.useLoaderData();
  const money = useMoney();
  const router = useRouter();
  const [modal, setModal] = useState<Modal>(null);
  const close = () => setModal(null);
  const s = summary.settings;
  const sum = (k: "pension" | "nhf" | "nhis") => summary.salary.reduce((n, r) => n + r[k], 0);

  const rentRate = cfg ? `${(cfg.rentRelief.rateOfAnnualRent * 100).toFixed(0)}%` : "—";
  const reliefs: Relief[] = [
    ...(s.annualRent > 0
      ? [
          {
            key: "rent",
            type: "Rent relief",
            detail: cfg ? `${rentRate} of ${money(s.annualRent)} rent · capped at ${money(cfg.rentRelief.capKobo)}` : `${money(s.annualRent)} rent · no bands for ${taxYear}`,
            amount: summary.tax.rentRelief,
            editable: { type: "rent" as const, entered: s.annualRent },
          },
        ]
      : []),
    ...(s.lifeAssurance > 0
      ? [{ key: "life", type: "Life assurance premium", detail: "Qualifying · annual", amount: s.lifeAssurance, editable: { type: "life" as const, entered: s.lifeAssurance } }]
      : []),
    ...(sum("pension") > 0 ? [{ key: "pension", type: "Pension contribution", detail: "From payslips · employee share", amount: sum("pension") }] : []),
    ...(sum("nhf") > 0 ? [{ key: "nhf", type: "NHF contribution", detail: "From payslips · statutory", amount: sum("nhf") }] : []),
    ...(sum("nhis") > 0 ? [{ key: "nhis", type: "NHIS contribution", detail: "From payslips · statutory", amount: sum("nhis") }] : []),
  ];

  const save = async (next: { annualRent: number; lifeAssurance: number }, message: string) => {
    try {
      await api.call("saveSettings", {
        params: { year: taxYear },
        body: { annualRentNaira: next.annualRent / 100, lifeAssuranceNaira: next.lifeAssurance / 100 },
      });
      await router.invalidate();
      toast.success(message);
    } catch (err) {
      toast.error("Couldn’t save relief", { description: errorMessage(err) });
      throw err;
    }
  };

  const addButton = (
    <Button className="flex-1 md:flex-none" onClick={() => setModal({ kind: "add" })}>
      <AppIcon name="plus" />
      Add relief
    </Button>
  );
  const actions = (r: Relief) =>
    r.editable ? (
      <div className="flex items-center justify-end gap-3.5">
        <RowAction icon="pen-line" onClick={() => setModal({ kind: "edit", relief: r })} label={`Edit ${r.type}`}>
          Edit
        </RowAction>
        <RowAction icon="trash-2" tone="danger" onClick={() => setModal({ kind: "delete", relief: r })} label={`Delete ${r.type}`}>
          Delete
        </RowAction>
      </div>
    ) : (
      <div className="flex justify-end">
        <Link to="/salary" search={{ year: taxYear }} className="inline-flex items-center gap-1.5 text-caption font-medium text-action hover:underline">
          <AppIcon name="briefcase" className="size-3.5" />
          Payslips
        </Link>
      </div>
    );

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Reliefs"
        description="Legal deductions that reduce your taxable income."
        actions={
          <>
            <YearSelect years={years} current={taxYear} />
            {addButton}
          </>
        }
      />

      {reliefs.length === 0 ? (
        <EmptyState
          icon="shield-check"
          title={`No reliefs in ${taxYear}`}
          body="Add rent or life assurance. Pension, NHF and NHIS from your payslips appear here automatically."
          action={addButton}
        />
      ) : (
        <>
          <SummaryBand
            metrics={[{ label: "Total reliefs claimed", kobo: summary.tax.totalReliefs, hint: `${plural(reliefs.length, "relief")} · applied before tax`, tone: "action" }]}
          />
          <BorderedTable>
            <TableSection show="desktop">
              <TableHead columns={COLUMNS} labels={["Type", "Detail", "Amount", <span className="block text-right">Actions</span>]} />
              {reliefs.map((r) => (
                <TableRow key={r.key} columns={COLUMNS}>
                  <span className="truncate font-medium">{r.type}</span>
                  <span className="truncate text-caption text-muted-foreground">{r.detail}</span>
                  <span className="tabular-nums">{money(r.amount)}</span>
                  {actions(r)}
                </TableRow>
              ))}
            </TableSection>
            <TableSection show="tablet">
              <TableHead columns={COLUMNS_MD} labels={["Type", "Detail", "Amount", <span className="block text-right">Actions</span>]} />
              {reliefs.map((r) => (
                <TableRow key={r.key} columns={COLUMNS_MD}>
                  <span className="truncate font-medium">{r.type}</span>
                  <span className="truncate text-caption text-muted-foreground">{r.detail}</span>
                  <span className="tabular-nums">{money(r.amount)}</span>
                  <div className="flex justify-end">
                    {r.editable ? (
                      <Button variant="outline" size="sm" onClick={() => setModal({ kind: "actions", relief: r })} aria-label={`More actions for ${r.type}`}>
                        More
                      </Button>
                    ) : (
                      actions(r)
                    )}
                  </div>
                </TableRow>
              ))}
            </TableSection>
            <TableSection show="mobile">
              {reliefs.map((r) => (
                <MobileRow key={r.key}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="truncate text-control font-semibold text-ink">{r.type}</span>
                    {r.editable ? (
                      <Button variant="outline" className="w-[72px]" onClick={() => setModal({ kind: "actions", relief: r })} aria-label={`More actions for ${r.type}`}>
                        More
                      </Button>
                    ) : (
                      actions(r)
                    )}
                  </div>
                  <div className="flex items-end justify-between gap-3">
                    <span className="text-caption text-muted-foreground">{r.detail}</span>
                    <span className="text-control font-semibold text-ink tabular-nums">{money(r.amount)}</span>
                  </div>
                </MobileRow>
              ))}
            </TableSection>
          </BorderedTable>
          <Footnote lead="Applied before tax.">Reliefs reduce taxable income, not the tax itself.</Footnote>
        </>
      )}

      <ReliefDialog
        open={modal?.kind === "add" || modal?.kind === "edit"}
        onOpenChange={(o) => !o && close()}
        taxYear={taxYear}
        rentNote={cfg ? `Relief is ${rentRate} of annual rent, capped at ${money(cfg.rentRelief.capKobo)}.` : `No tax bands for ${taxYear} yet; this is stored and applies once they’re added.`}
        editing={modal?.kind === "edit" ? modal.relief.editable : undefined}
        onDelete={modal?.kind === "edit" ? () => setModal({ kind: "delete", relief: modal.relief }) : undefined}
        onSave={async (type, amount) => {
          const next = { annualRent: s.annualRent, lifeAssurance: s.lifeAssurance };
          if (type === "rent") next.annualRent = amount;
          else next.lifeAssurance = amount;
          await save(next, `${TYPE_LABEL[type]} saved`);
          close();
        }}
      />
      {modal?.kind === "actions" && modal.relief.editable && (
        <ActionsDialog
          open
          onOpenChange={(o) => !o && close()}
          title="Relief actions"
          subtitle={`${modal.relief.type} · ${taxYear}`}
          actions={[
            { label: "Edit relief", icon: "pen-line", onClick: () => setModal({ kind: "edit", relief: modal.relief }) },
            { label: "Delete relief", icon: "trash-2", tone: "danger", onClick: () => setModal({ kind: "delete", relief: modal.relief }) },
          ]}
        />
      )}
      <ConfirmDelete
        open={modal?.kind === "delete"}
        onOpenChange={(o) => !o && close()}
        title="Delete relief?"
        body={modal?.kind === "delete" ? `${modal.relief.type} for ${taxYear} will be removed. Taxable income and the estimate update. Cannot undo.` : ""}
        onConfirm={async () => {
          if (modal?.kind !== "delete" || !modal.relief.editable) return;
          const next = { annualRent: s.annualRent, lifeAssurance: s.lifeAssurance };
          if (modal.relief.editable.type === "rent") next.annualRent = 0;
          else next.lifeAssurance = 0;
          await save(next, `${modal.relief.type} deleted`).catch(() => undefined);
        }}
      />
    </div>
  );
}

function ReliefDialog({
  open,
  onOpenChange,
  taxYear,
  rentNote,
  editing,
  onDelete,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  taxYear: number;
  rentNote: string;
  editing?: { type: EditableType; entered: number };
  onDelete?: () => void;
  onSave: (type: EditableType, amountKobo: number) => Promise<void>;
}) {
  const formId = useId();
  const symbol = useCurrencySymbol();
  const [type, setType] = useState<EditableType>("rent");
  const [busy, setBusy] = useState(false);
  const current = editing?.type ?? type;

  return (
    <FormDialog
      open={open}
      onOpenChange={(o) => {
        if (o) setType("rent");
        onOpenChange(o);
      }}
      title={editing ? "Edit relief" : "Add relief"}
      subtitle={editing ? `${TYPE_LABEL[editing.type]} · ${taxYear}` : undefined}
      footer={<DialogActions form={formId} busy={busy} submitLabel={editing ? "Save changes" : "Save relief"} onCancel={() => onOpenChange(false)} onDelete={onDelete} />}
    >
      <form
        id={formId}
        key={`${open}-${editing?.type ?? "new"}`}
        className="flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const raw = String(new FormData(e.currentTarget).get("amount") ?? "").replace(/[,\s]/g, "");
          const value = Number(raw);
          if (!Number.isFinite(value) || value < 0) {
            toast.error("Enter a valid amount");
            return;
          }
          setBusy(true);
          try {
            await onSave(current, Math.round(value * 100));
          } catch {
            // toast already shown
          } finally {
            setBusy(false);
          }
        }}
      >
        {editing ? (
          <FormField label="Type">
            <Input value={TYPE_LABEL[editing.type]} readOnly className="bg-wash" />
          </FormField>
        ) : (
          <SelectField
            label="Type"
            required
            value={type}
            onValueChange={(v) => setType(v as EditableType)}
            options={[
              { value: "rent", label: TYPE_LABEL.rent },
              { value: "life", label: TYPE_LABEL.life },
            ]}
          />
        )}
        <FormField
          label={current === "rent" ? `Annual rent paid (${symbol})` : `Premiums paid (${symbol})`}
          required
          hint={current === "rent" ? rentNote : "Premiums on a qualifying life assurance policy for yourself or your spouse."}
        >
          <Input name="amount" required inputMode="decimal" placeholder="0.00" defaultValue={editing ? editing.entered / 100 : undefined} />
        </FormField>
        <FormField label="Year">
          <Input value={String(taxYear)} readOnly className="bg-wash" />
        </FormField>
        <p className="text-caption text-muted-foreground">Pension, NHF and NHIS come from your payslips. Edit them on the Salary page.</p>
      </form>
    </FormDialog>
  );
}
