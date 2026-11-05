import { resolveYear } from "@/lib/year";
import { useState } from "react";
import { createFileRoute, Link, notFound, useNavigate, useRouter } from "@tanstack/react-router";
import type { Expense, IncomeSource, SourceSummary } from "@simple-tax/core";
import { toast } from "sonner";
import { api } from "@/api";
import { AppIcon } from "@/components/app-icon";
import { ExpenseDialog } from "@/components/expense-dialog";
import { PayoutsPanel } from "@/components/payouts-panel";
import { PayslipsPanel } from "@/components/payslips-panel";
import { SourceDialog } from "@/components/source-dialog";
import { Button } from "@/components/ui/button";
import {
  ActionsMenu,
  BorderedTable,
  ConfirmDelete,
  EmptyState,
  Footnote,
  MobileRow,
  RowAction,
  SummaryBand,
  TableHead,
  TableRow,
  TableSection,
  TableTitle,
  YearSelect,
  useMoney,
} from "@/components/kit";
import { errorMessage, plural, shortDate } from "@/lib/format";
import { EMPLOYMENT_TYPE_LABEL, type PayoutOption } from "@/lib/records";
import { DeductedChip, expenseDeleteCopy, linkLabel } from "@/lib/expense-links";

export const Route = createFileRoute("/_app/sources/$id")({
  validateSearch: (search: Record<string, unknown>) => {
    const s: { year?: number } = {};
    if (search.year != null) s.year = Number(search.year);
    return s;
  },
  loaderDeps: ({ search: { year } }) => ({ year }),
  loader: async ({ params, deps }) => {
    const id = Number(params.id);
    const [{ years }, sources, payouts] = await Promise.all([api.call("listYears"), api.call("listSources"), api.call("allIncomes")]);
    const source = sources.find((x) => x.id === id);
    if (!source) throw notFound();
    const taxYear = resolveYear(deps.year, years);
    const summary = await api.call("getSummary", { params: { year: taxYear } });
    return { years, taxYear, summary, sources, source, payouts };
  },
  component: SourcePage,
});

const EXPENSE_COLUMNS = "90px minmax(0,1fr) 200px 130px 150px";

/** One income source (board row 10 "Income source (freelance / salaried)"). */
function SourcePage() {
  const { years, taxYear, summary, sources, source, payouts } = Route.useLoaderData();
  const money = useMoney();
  const router = useRouter();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const [modal, setModal] = useState<"edit" | "archive" | "delete" | "add-expense" | null>(null);
  const [expenseModal, setExpenseModal] = useState<{ kind: "edit" | "delete"; row: Expense } | null>(null);

  const year: SourceSummary = summary.sources.find((x) => x.id === source.id) ?? {
    ...source, gross: 0, costs: 0, deductibleCosts: 0, net: 0, contribution: 0, credits: 0, taxShare: 0, share: 0, records: 0,
  };
  const salaried = source.type === "salaried";
  const payslips = summary.salary.filter((r) => r.sourceId === source.id);
  const incomes = summary.incomes.filter((r) => r.sourceId === source.id);
  const expenses = summary.expenses.filter((r) => r.sourceId === source.id);
  const paye = payslips.reduce((n, r) => n + r.payeDeducted, 0);
  const t = summary.tax;
  const shareHint = t.configMissing ? "No tax bands for this year" : `Share of tax ${money(year.taxShare)} · ${Math.round(year.share * 100)}%`;
  const kind = salaried
    ? `Salaried · ${EMPLOYMENT_TYPE_LABEL[source.employmentType ?? "full-time"]}`
    : `Freelance${source.businessName && source.businessName !== source.name ? ` · ${source.businessName}` : ""}`;
  const description = [kind, source.notes].filter(Boolean).join(" · ");
  const empty = year.records === 0;

  const primary = (
    <Button className="flex-1 md:flex-none" disabled={source.archived} onClick={() => setCreating(true)}>
      <AppIcon name="plus" />
      {salaried ? "Add payslip" : "Record payout"}
    </Button>
  );

  return (
    <div className="flex flex-col gap-5 lg:gap-7">
      <Link to="/income" search={{ year: taxYear }} className="flex h-8 w-fit items-center gap-2 text-control text-muted-foreground hover:text-ink md:h-10">
        <AppIcon name="arrow-left" />
        Income
      </Link>

      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0 space-y-1">
          <h1 className="flex items-center gap-3 text-title font-semibold tracking-tight text-ink">
            <span className="truncate">{source.name}</span>
            {source.archived && <span className="rounded-md bg-wash px-2 py-0.5 text-caption font-medium text-muted-foreground">Archived</span>}
          </h1>
          <p className="text-intro text-muted-foreground">{description}</p>
        </div>
        <div className="flex w-full items-center gap-2 md:w-auto">
          <YearSelect years={years} current={taxYear} />
          <Button variant="outline" className="hidden md:inline-flex" onClick={() => setModal("edit")}>
            <AppIcon name="pen-line" />
            Edit source
          </Button>
          {primary}
          <ActionsMenu
            title="Source actions"
            subtitle={source.name}
            actions={[
              { label: "Edit source", icon: "pen-line", onClick: () => setModal("edit") },
              { label: "Record expense", icon: "receipt", onClick: () => setModal("add-expense") },
              { label: "All expenses for this source", icon: "list", onClick: () => navigate({ to: "/expenses", search: { year: taxYear, source: source.id } }) },
              source.archived
                ? { label: "Restore source", icon: "archive-restore", onClick: () => setModal("archive") }
                : { label: "Archive source", icon: "archive", onClick: () => setModal("archive") },
              { label: "Delete source", icon: "trash-2", tone: "danger", onClick: () => setModal("delete") },
            ]}
          >
            <Button variant="ghost" size="icon" aria-label="More source actions">
              <AppIcon name="ellipsis" />
            </Button>
          </ActionsMenu>
        </div>
      </div>

      <SummaryBand
        metrics={
          salaried
            ? [
                { label: "Gross pay", kobo: year.gross, hint: `${plural(payslips.length, "payslip")} · ${taxYear}` },
                { label: "PAYE withheld", kobo: paye, hint: "Credit against your tax" },
                { label: "Net pay", kobo: year.gross - paye, hint: shareHint, tone: "action" },
              ]
            : [
                { label: "Gross received", kobo: year.gross, hint: `${plural(incomes.length, "payout")} · ${taxYear}` },
                { label: "Deductible costs", kobo: year.deductibleCosts, hint: `${plural(expenses.length, "expense")} in this source` },
                { label: "Net kept", kobo: year.net, hint: shareHint, tone: "action" },
              ]
        }
      />

      {salaried ? (
        <PayslipsPanel taxYear={taxYear} rows={payslips} source={source} creating={creating} onCreatingChange={setCreating} />
      ) : (
        <PayoutsPanel taxYear={taxYear} rows={incomes} source={source} sources={sources} creating={creating} onCreatingChange={setCreating} />
      )}

      <div className="flex flex-col gap-3">
        <TableTitle title="Expenses" count={expenses.length} note={salaried ? "Tracked for your records · not deductible" : "Job costs and overheads of this source"} />
        {salaried && (
          <Footnote lead="Work costs aren’t deducted.">Employees can’t deduct work costs. Expenses here count in this source’s net, but never reduce your tax.</Footnote>
        )}
        {expenses.length === 0 ? (
          <EmptyState
            icon="receipt"
            title={`No expenses in ${taxYear}`}
            body={salaried ? "Track work costs here if you want them on record." : "Record job costs and overheads; they reduce this source’s profit."}
            action={
              <Button variant="outline" disabled={source.archived} onClick={() => setModal("add-expense")}>
                <AppIcon name="plus" />
                Record expense
              </Button>
            }
          />
        ) : (
          <BorderedTable>
            <TableSection show="wide">
              <TableHead columns={EXPENSE_COLUMNS} labels={["Date", "Description", salaried ? "Tax" : "Linked to", <span className="block text-right">Amount</span>, <span className="block text-right">Actions</span>]} />
              {expenses.map((e) => (
                <TableRow key={e.id} columns={EXPENSE_COLUMNS}>
                  <span className="text-caption text-muted-foreground">{shortDate(e.date)}</span>
                  <Link to="/expenses/$id" params={{ id: String(e.id) }} search={{ year: taxYear }} className="truncate font-medium text-ink hover:underline">
                    {e.description}
                  </Link>
                  <ExpenseLink row={e} payouts={payouts} salaried={salaried} />
                  <span className="text-right tabular-nums">{money(e.amount)}</span>
                  <div className="flex items-center justify-end gap-3.5">
                    <RowAction icon="pen-line" onClick={() => setExpenseModal({ kind: "edit", row: e })} label={`Edit ${e.description}`}>
                      Edit
                    </RowAction>
                    <RowAction icon="trash-2" tone="danger" onClick={() => setExpenseModal({ kind: "delete", row: e })} label={`Delete ${e.description}`}>
                      Delete
                    </RowAction>
                  </div>
                </TableRow>
              ))}
            </TableSection>
            <TableSection show="mobile">
              {expenses.map((e) => (
                <MobileRow key={e.id}>
                  <div className="flex items-center justify-between gap-3">
                    <Link to="/expenses/$id" params={{ id: String(e.id) }} search={{ year: taxYear }} className="truncate text-control font-semibold text-ink">
                      {e.description}
                    </Link>
                    <span className="text-control font-semibold tabular-nums">{money(e.amount)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 text-caption text-muted-foreground">
                    <span>{shortDate(e.date)}</span>
                    <ExpenseLink row={e} payouts={payouts} salaried={salaried} />
                  </div>
                </MobileRow>
              ))}
            </TableSection>
          </BorderedTable>
        )}
      </div>

      <SourceDialog open={modal === "edit"} onOpenChange={(o) => !o && setModal(null)} source={source} taxYear={taxYear} />
      <ExpenseDialog
        open={modal === "add-expense"}
        onOpenChange={(o) => !o && setModal(null)}
        taxYear={taxYear}
        payouts={payouts}
        sources={sources}
        presetSourceId={source.id}
      />
      {expenseModal?.kind === "edit" && (
        <ExpenseDialog
          open
          onOpenChange={(o) => !o && setExpenseModal(null)}
          taxYear={taxYear}
          payouts={payouts}
          sources={sources}
          expense={expenseModal.row}
          onDelete={() => setExpenseModal({ kind: "delete", row: expenseModal.row })}
        />
      )}
      <ConfirmDelete
        open={expenseModal?.kind === "delete"}
        onOpenChange={(o) => !o && setExpenseModal(null)}
        title="Delete expense?"
        body={expenseModal?.kind === "delete" ? expenseDeleteCopy(expenseModal.row, payouts) : ""}
        onConfirm={async () => {
          if (expenseModal?.kind !== "delete") return;
          try {
            await api.call("deleteExpense", { params: { id: expenseModal.row.id } });
            await router.invalidate();
            toast.success("Expense deleted", { description: expenseModal.row.description });
          } catch (err) {
            toast.error("Couldn’t delete expense", { description: errorMessage(err) });
          }
        }}
      />
      <ArchiveConfirm open={modal === "archive"} onOpenChange={(o) => !o && setModal(null)} source={source} />
      <ConfirmDelete
        open={modal === "delete"}
        onOpenChange={(o) => !o && setModal(null)}
        title="Delete income source?"
        confirmLabel="Delete source"
        body={
          empty
            ? `${source.name} will be removed. Only a source with no payslips, payouts or expenses in any year can be deleted; archive it otherwise. Cannot undo.`
            : `${source.name} has records in ${taxYear}. Move or delete them first, or archive the source to hide it from the record forms.`
        }
        onConfirm={async () => {
          try {
            await api.call("deleteSource", { params: { id: source.id } });
            toast.success("Income source deleted", { description: source.name });
            await navigate({ to: "/income", search: { year: taxYear } });
          } catch (err) {
            toast.error("Couldn’t delete source", { description: errorMessage(err) });
          }
        }}
      />
    </div>
  );
}

function ExpenseLink({ row, payouts, salaried }: { row: Expense; payouts: PayoutOption[]; salaried: boolean }) {
  if (salaried)
    return (
      <span className="inline-flex h-6 w-fit items-center gap-1.5 rounded-md bg-warning-tint px-2 text-caption font-medium text-warning">
        <AppIcon name="circle-alert" className="size-3.5" />
        Not deductible
      </span>
    );
  const l = linkLabel(row, payouts);
  return l.cross ? <DeductedChip year={row.taxYear} /> : <span className="truncate text-caption text-muted-foreground">{l.text}</span>;
}

/** Archive hides a source from pickers; its records stay in every year's totals and reports. */
function ArchiveConfirm({ open, onOpenChange, source }: { open: boolean; onOpenChange: (open: boolean) => void; source: IncomeSource }) {
  const router = useRouter();
  const restoring = source.archived;
  return (
    <ConfirmDelete
      open={open}
      onOpenChange={onOpenChange}
      tone="neutral"
      title={restoring ? "Restore income source?" : "Archive income source?"}
      confirmLabel={restoring ? "Restore source" : "Archive source"}
      body={
        restoring
          ? `${source.name} comes back to the record forms.`
          : `${source.name} is hidden from the record forms. Its payslips, payouts and expenses stay in every year’s totals and reports. You can restore it any time.`
      }
      onConfirm={async () => {
        try {
          await api.call("updateSource", {
            params: { id: source.id },
            body: { name: source.name, employer: source.employer, businessName: source.businessName, employmentType: source.employmentType, notes: source.notes, archived: !restoring },
          });
          await router.invalidate();
          toast.success(restoring ? "Source restored" : "Source archived", { description: source.name });
        } catch (err) {
          toast.error("Couldn’t update source", { description: errorMessage(err) });
        }
      }}
    />
  );
}

