import { useEffect, useId, useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { getConfig, hasConfig, ReliefTypes, type Expense, type Relief, type ReliefType } from "@simple-tax/core";
import { toast } from "sonner";
import { api } from "@/api";
import { AppIcon } from "@/components/app-icon";
import { PageHeader } from "@/components/page-header";
import { PendingFiles } from "@/components/receipts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  ActionsMenu,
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
import { errorMessage, longDate, plural } from "@/lib/format";
import { resolveYear } from "@/lib/year";

export const Route = createFileRoute("/_app/reliefs")({
  validateSearch: (search: Record<string, unknown>) => {
    const s: { year?: number } = {};
    if (search.year != null) s.year = Number(search.year);
    return s;
  },
  loaderDeps: ({ search: { year } }) => ({ year }),
  loader: async ({ deps }) => {
    const { years } = await api.call("listYears");
    const taxYear = resolveYear(deps.year, years);
    const [summary, expenses] = await Promise.all([api.call("getSummary", { params: { year: taxYear } }), api.call("listExpenses", { params: { year: taxYear } })]);
    const cfg = hasConfig(taxYear) ? getConfig(taxYear) : null;
    return { years, taxYear, summary, expenses, cfg };
  },
  component: ReliefsPage,
});

export const RELIEF_LABEL: Record<ReliefType, string> = {
  rent: "Rent relief",
  life_assurance: "Life assurance premium",
  pension: "Pension contribution",
  nhf: "NHF contribution",
  nhis: "NHIS contribution",
  mortgage_interest: "Mortgage interest",
};

const AMOUNT_LABEL: Record<ReliefType, string> = {
  rent: "Annual rent paid",
  life_assurance: "Premiums paid",
  pension: "Contribution",
  nhf: "Contribution",
  nhis: "Contribution",
  mortgage_interest: "Interest paid",
};

const COLUMNS = "minmax(0,1fr) minmax(0,1.2fr) 140px 150px";
const COLUMNS_MD = "minmax(0,1fr) minmax(0,1fr) 120px 72px";

/** A row on the page: a stored relief, or a contribution summed from payslips (read-only). */
type Row = { key: string; type: string; detail: string; amount: number; relief?: Relief; expense?: Expense };

type Modal = { kind: "add" } | { kind: "edit"; relief: Relief } | { kind: "delete"; relief: Relief } | null;

function ReliefsPage() {
  const { years, taxYear, summary, expenses, cfg } = Route.useLoaderData();
  const money = useMoney();
  const router = useRouter();
  const [modal, setModal] = useState<Modal>(null);
  const close = () => setModal(null);
  const fromPayslips = (k: "pension" | "nhf" | "nhis") => summary.salary.reduce((n, r) => n + r[k], 0);

  const rows: Row[] = [
    ...summary.reliefs.map((r) => {
      const expense = expenses.find((e) => e.id === r.expenseId);
      const rent = r.type === "rent" && cfg ? ` · ${(cfg.rentRelief.rateOfAnnualRent * 100).toFixed(0)}% applies, capped at ${money(cfg.rentRelief.capKobo)}` : "";
      return { key: `r${r.id}`, type: RELIEF_LABEL[r.type], detail: `${r.detail || "—"}${rent}`, amount: r.amount, relief: r, expense };
    }),
    ...(["pension", "nhf", "nhis"] as const)
      .filter((k) => fromPayslips(k) > 0)
      .map((k) => ({ key: `p${k}`, type: RELIEF_LABEL[k], detail: "From payslips", amount: fromPayslips(k) })),
  ];

  const menu = (r: Relief) => ({
    title: "Relief actions",
    subtitle: `${RELIEF_LABEL[r.type]} · ${taxYear}`,
    actions: [
      { label: "Edit relief", icon: "pen-line", onClick: () => setModal({ kind: "edit", relief: r }) },
      { label: "Delete relief", icon: "trash-2", tone: "danger" as const, onClick: () => setModal({ kind: "delete", relief: r }) },
    ],
  });
  const payslipLink = (
    <Link to="/salary" search={{ year: taxYear }} className="inline-flex items-center gap-1.5 text-caption font-medium text-action hover:underline">
      <AppIcon name="briefcase" className="size-3.5" />
      Payslips
    </Link>
  );
  const addButton = (
    <Button className="flex-1 md:flex-none" onClick={() => setModal({ kind: "add" })}>
      <AppIcon name="plus" />
      Add relief
    </Button>
  );
  const linked = (r: Row) =>
    r.expense ? (
      <Link to="/expenses/$id" params={{ id: String(r.expense.id) }} search={{ year: r.expense.taxYear }} className="block truncate text-caption text-action hover:underline">
        Linked: {r.expense.description}
      </Link>
    ) : null;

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

      {rows.length === 0 ? (
        <EmptyState
          icon="shield-check"
          title={`No reliefs in ${taxYear}`}
          body="Add rent, life assurance or mortgage interest. Pension, NHF and NHIS from your payslips appear here automatically."
          action={addButton}
        />
      ) : (
        <>
          <SummaryBand
            metrics={[{ label: "Total reliefs claimed", kobo: summary.tax.totalReliefs, hint: `${plural(rows.length, "relief")} · applied before tax`, tone: "action" }]}
          />
          <BorderedTable>
            <TableSection show="desktop">
              <TableHead columns={COLUMNS} labels={["Type", "Detail", "Amount", <span className="block text-right">Actions</span>]} />
              {rows.map((r) => (
                <TableRow key={r.key} columns={COLUMNS}>
                  <span className="truncate font-medium">{r.type}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-caption text-muted-foreground">{r.detail}</span>
                    {linked(r)}
                  </span>
                  <span className="tabular-nums">{money(r.amount)}</span>
                  {r.relief ? (
                    <div className="flex items-center justify-end gap-3.5">
                      <RowAction icon="pen-line" onClick={() => setModal({ kind: "edit", relief: r.relief! })} label={`Edit ${r.type}`}>
                        Edit
                      </RowAction>
                      <RowAction icon="trash-2" tone="danger" onClick={() => setModal({ kind: "delete", relief: r.relief! })} label={`Delete ${r.type}`}>
                        Delete
                      </RowAction>
                    </div>
                  ) : (
                    <div className="flex justify-end">{payslipLink}</div>
                  )}
                </TableRow>
              ))}
            </TableSection>
            <TableSection show="tablet">
              <TableHead columns={COLUMNS_MD} labels={["Type", "Detail", "Amount", <span className="block text-right">Actions</span>]} />
              {rows.map((r) => (
                <TableRow key={r.key} columns={COLUMNS_MD}>
                  <span className="truncate font-medium">{r.type}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-caption text-muted-foreground">{r.detail}</span>
                    {linked(r)}
                  </span>
                  <span className="tabular-nums">{money(r.amount)}</span>
                  <div className="flex justify-end">
                    {r.relief ? (
                      <ActionsMenu {...menu(r.relief)}>
                        <Button variant="outline" size="sm" aria-label={`More actions for ${r.type}`}>
                          More
                        </Button>
                      </ActionsMenu>
                    ) : (
                      payslipLink
                    )}
                  </div>
                </TableRow>
              ))}
            </TableSection>
            <TableSection show="mobile">
              {rows.map((r) => (
                <MobileRow key={r.key}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="truncate text-control font-semibold text-ink">{r.type}</span>
                    {r.relief ? (
                      <ActionsMenu {...menu(r.relief)}>
                        <Button variant="outline" className="w-[72px]" aria-label={`More actions for ${r.type}`}>
                          More
                        </Button>
                      </ActionsMenu>
                    ) : (
                      payslipLink
                    )}
                  </div>
                  <div className="flex items-end justify-between gap-3">
                    <span className="min-w-0 text-caption text-muted-foreground">
                      {r.detail}
                      {linked(r)}
                    </span>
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
        years={years}
        taxYear={taxYear}
        expenses={expenses}
        relief={modal?.kind === "edit" ? modal.relief : undefined}
        rentNote={cfg ? `Relief is ${(cfg.rentRelief.rateOfAnnualRent * 100).toFixed(0)}% of annual rent, capped at ${money(cfg.rentRelief.capKobo)}.` : undefined}
        onDelete={modal?.kind === "edit" ? () => setModal({ kind: "delete", relief: modal.relief }) : undefined}
      />
      <ConfirmDelete
        open={modal?.kind === "delete"}
        onOpenChange={(o) => !o && close()}
        title="Delete relief?"
        body={modal?.kind === "delete" ? `${RELIEF_LABEL[modal.relief.type]} for ${modal.relief.taxYear} will be removed. Any linked expense stays. Taxable income and the estimate update. Cannot undo.` : ""}
        onConfirm={async () => {
          if (modal?.kind !== "delete") return;
          try {
            await api.call("deleteRelief", { params: { id: modal.relief.id } });
            await router.invalidate();
            toast.success("Relief deleted", { description: RELIEF_LABEL[modal.relief.type] });
          } catch (err) {
            toast.error("Couldn’t delete relief", { description: errorMessage(err) });
          }
        }}
      />
    </div>
  );
}

const NO_LINK = "none";
const NEW_EXPENSE = "new";

/** Add relief / Edit relief (board row 08), with an optional linked expense — existing or created inline. */
function ReliefDialog({
  open,
  onOpenChange,
  years,
  taxYear,
  expenses,
  relief,
  rentNote,
  onDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  years: number[];
  taxYear: number;
  expenses: Expense[];
  relief?: Relief;
  rentNote?: string;
  onDelete?: () => void;
}) {
  const router = useRouter();
  const formId = useId();
  const symbol = useCurrencySymbol();
  const [type, setType] = useState<ReliefType>("rent");
  const [year, setYear] = useState(String(taxYear));
  const [link, setLink] = useState(NO_LINK);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setType(relief?.type ?? "rent");
    setYear(String(relief?.taxYear ?? taxYear));
    setLink(relief?.expenseId != null ? String(relief.expenseId) : NO_LINK);
    setFiles([]);
  }, [open, relief, taxYear]);

  const yearOptions = [...new Set([Number(year), ...years])].sort((a, b) => b - a);

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={relief ? "Edit relief" : "Add relief"}
      subtitle={relief ? `${RELIEF_LABEL[relief.type]} · ${relief.taxYear}` : undefined}
      footer={<DialogActions form={formId} busy={busy} submitLabel={relief ? "Save changes" : "Save relief"} onCancel={() => onOpenChange(false)} onDelete={onDelete} />}
    >
      <form
        id={formId}
        key={`${open}-${relief?.id ?? "new"}`}
        className="flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const amount = String(f.get("amount") ?? "").replace(/[,\s]/g, "");
          setBusy(true);
          try {
            let expenseId: number | null = link === NO_LINK || link === NEW_EXPENSE ? null : Number(link);
            if (link === NEW_EXPENSE) {
              const created = await api.call("createExpense", {
                fields: {
                  date: String(f.get("expenseDate")),
                  description: String(f.get("expenseDescription")),
                  amountNaira: String(f.get("expenseAmount") ?? "").replace(/[,\s]/g, ""),
                  category: "other",
                } as never,
                files,
              });
              expenseId = created.id;
            }
            const body = { taxYear: Number(year), type, detail: String(f.get("detail") ?? ""), amountNaira: Number(amount), expenseId };
            if (relief) await api.call("updateRelief", { params: { id: relief.id }, body });
            else await api.call("createRelief", { body });
            await router.invalidate();
            onOpenChange(false);
            toast.success(relief ? "Relief updated" : "Relief saved", { description: `${RELIEF_LABEL[type]} · ${year}` });
          } catch (err) {
            toast.error("Couldn’t save relief", { description: errorMessage(err) });
          } finally {
            setBusy(false);
          }
        }}
      >
        <SelectField
          label="Type"
          required
          value={type}
          onValueChange={(v) => setType(v as ReliefType)}
          options={ReliefTypes.map((t) => ({ value: t, label: RELIEF_LABEL[t] }))}
        />
        <FormField label="Detail" required>
          <Input name="detail" required placeholder={type === "rent" ? "Flat, Yaba · landlord receipt" : "Policy or account reference"} defaultValue={relief?.detail} />
        </FormField>
        <FormField label={`${AMOUNT_LABEL[type]} (${symbol})`} required hint={type === "rent" ? rentNote : undefined}>
          <Input name="amount" required inputMode="decimal" placeholder="0.00" defaultValue={relief ? relief.amount / 100 : undefined} />
        </FormField>
        <SelectField label="Year" required value={year} onValueChange={setYear} options={yearOptions.map((y) => ({ value: String(y), label: String(y) }))} />
        <SelectField
          label="Linked to expense · Optional"
          value={link}
          onValueChange={setLink}
          options={[
            { value: NO_LINK, label: "No linked expense" },
            ...expenses.map((x) => ({ value: String(x.id), label: `${x.description} · ${longDate(x.date)}` })),
            { value: NEW_EXPENSE, label: "+ Create new expense" },
          ]}
        />
        {link === NEW_EXPENSE && (
          <div className="flex flex-col gap-3 rounded-card border border-rule p-3">
            <p className="label-mono">New expense</p>
            <FormField label="Description" required>
              <Input name="expenseDescription" required placeholder="Rent — 2026" />
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label={`Amount (${symbol})`} required>
                <Input name="expenseAmount" required inputMode="decimal" placeholder="0.00" />
              </FormField>
              <FormField label="Date" required>
                <Input name="expenseDate" type="date" required defaultValue={`${year}-01-01`} />
              </FormField>
            </div>
            <PendingFiles files={files} onChange={setFiles} />
            <p className="text-caption text-muted-foreground">Saved with the relief and linked automatically.</p>
          </div>
        )}
        <p className="text-caption text-muted-foreground">Pension, NHF and NHIS on your payslips are counted already; add only what isn’t on a payslip.</p>
      </form>
    </FormDialog>
  );
}
