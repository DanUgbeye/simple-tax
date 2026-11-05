import { resolveYear } from "@/lib/year";
import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import type { Expense, IncomeSource } from "@simple-tax/core";
import { toast } from "sonner";
import { api } from "@/api";
import { AppIcon } from "@/components/app-icon";
import { ExpenseDialog } from "@/components/expense-dialog";
import { PageHeader } from "@/components/page-header";
import { ReceiptsDialog } from "@/components/receipts";
import { Button } from "@/components/ui/button";
import {
  ActionsMenu,
  type ActionItem,
  BorderedTable,
  ConfirmDelete,
  EmptyState,
  FormDialog,
  MobileRow,
  Pagination,
  RowAction,
  SearchField,
  SelectField,
  SummaryBand,
  TableHead,
  TableRow,
  TableSection,
  YearSelect,
  MissingAmountChip,
  useMoney,
} from "@/components/kit";
import { errorMessage, longDate, plural, shortDate } from "@/lib/format";
import { CATEGORY_LABEL, expenseFields, paginate, type PayoutOption } from "@/lib/records";
import { DeductedChip, expenseDeleteCopy, linkLabel } from "@/lib/expense-links";

export const Route = createFileRoute("/_app/expenses/")({
  validateSearch: (search: Record<string, unknown>) => {
    const s: { year?: number; link?: number; source?: number } = {};
    if (search.year != null) s.year = Number(search.year);
    if (search.link != null) s.link = Number(search.link);
    if (search.source != null) s.source = Number(search.source);
    return s;
  },
  loaderDeps: ({ search }) => ({ year: search.year }),
  loader: async ({ deps }) => {
    const { years } = await api.call("listYears");
    const taxYear = resolveYear(deps.year, years);
    const [rows, payouts, sources] = await Promise.all([api.call("listExpenses", { params: { year: taxYear } }), api.call("allIncomes"), api.call("listSources")]);
    return { years, taxYear, rows, payouts, sources };
  },
  component: ExpensesPage,
});

type Sort = "newest" | "oldest" | "amount";
type Filters = { source: string; linked: "any" | "linked" | "unlinked"; category: string; sort: Sort };
const NO_FILTERS: Filters = { source: "all", linked: "any", category: "all", sort: "newest" };
const SORT_LABEL: Record<Sort, string> = { newest: "Newest first", oldest: "Oldest first", amount: "Highest amount" };
const COLUMNS = "90px minmax(0,1fr) 210px 120px 150px";
const COLUMNS_MD = "64px minmax(0,1fr) 160px 110px 72px";

type RowMenu = { title: string; subtitle: string; actions: ActionItem[] };

type Modal =
  | { kind: "create" }
  | { kind: "edit"; row: Expense; focus?: string }
  | { kind: "receipts"; row: Expense }
  | { kind: "delete"; row: Expense }
  | { kind: "filters" }
  | null;

function ExpensesPage() {
  const { years, taxYear, rows, payouts, sources } = Route.useLoaderData();
  const { link, source: sourceParam } = Route.useSearch();
  const sourceById = useMemo(() => new Map(sources.map((x) => [x.id, x])), [sources]);
  const money = useMoney();
  const router = useRouter();
  const navigate = useNavigate();
  const [modal, setModal] = useState<Modal>(null);
  const [query, setQuery] = useState("");
  // "View expenses" from a source lands here with ?source=<id>.
  const [filters, setFilters] = useState<Filters>(() => ({ ...NO_FILTERS, source: sourceParam != null ? String(sourceParam) : "all" }));
  const [page, setPage] = useState(1);
  const close = () => {
    setModal(null);
    if (link != null) navigate({ to: ".", search: { year: taxYear }, replace: true });
  };

  // "Add expense" from a payout lands here with ?link=<payout id>.
  useEffect(() => {
    if (link != null) setModal({ kind: "create" });
  }, [link]);

  const total = rows.reduce((s, r) => s + r.amount, 0);
  const linked = rows.filter((r) => r.incomeId != null);
  const linkedTotal = linked.reduce((s, r) => s + r.amount, 0);
  const jobs = new Set(linked.map((r) => r.incomeId)).size;
  const categories = useMemo(() => [...new Set(rows.map((r) => r.category))].sort(), [rows]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows
      .filter(
        (r) =>
          (!q || [r.description, r.vendor ?? ""].some((s) => s.toLowerCase().includes(q))) &&
          (filters.source === "all" || String(r.sourceId) === filters.source) &&
          (filters.linked === "any" || (filters.linked === "linked") === (r.incomeId != null)) &&
          (filters.category === "all" || r.category === filters.category),
      )
      .sort((a, b) => (filters.sort === "amount" ? b.amount - a.amount : filters.sort === "oldest" ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)));
  }, [rows, query, filters]);
  const paged = paginate(visible, page);

  const openDetails = (r: Expense) => navigate({ to: "/expenses/$id", params: { id: String(r.id) }, search: { year: taxYear } });
  const recordButton = (
    <Button className="flex-1 md:flex-none" onClick={() => setModal({ kind: "create" })}>
      <AppIcon name="plus" />
      Record expense
    </Button>
  );

  const rowActions = (row: Expense): RowMenu => ({
    title: "Expense actions",
    subtitle: `${row.description} · ${longDate(row.date)}`,
    actions: [
            { label: "Edit expense", icon: "pen-line", onClick: () => setModal({ kind: "edit", row: row }) },
            { label: "Manage receipts", icon: "file-text", onClick: () => setModal({ kind: "receipts", row: row }) },
            { label: "View details", icon: "eye", onClick: () => openDetails(row) },
            { label: "Delete expense", icon: "trash-2", tone: "danger", onClick: () => setModal({ kind: "delete", row: row }) },
          ],
  });

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Expenses"
        description="Job costs that net against payouts, and overheads that still count."
        actions={
          <>
            <YearSelect years={years} current={taxYear} />
            {recordButton}
          </>
        }
      />

      {rows.length === 0 ? (
        <EmptyState icon="receipt" title={`No expenses in ${taxYear}`} body="Job costs and overheads will appear here once you record them." action={recordButton} />
      ) : (
        <>
          <div className="flex flex-col gap-2 md:flex-row md:items-end md:gap-3">
            <SearchField
              label="Search expenses"
              placeholder="Search by name or description"
              value={query}
              onChange={(v) => {
                setQuery(v);
                setPage(1);
              }}
            />
            <div className="flex gap-2 md:w-60">
              <Button variant="outline" className="flex-1" onClick={() => setModal({ kind: "filters" })}>
                <AppIcon name="sliders-horizontal" />
                Filters
              </Button>
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setFilters((f) => ({ ...f, sort: f.sort === "newest" ? "oldest" : f.sort === "oldest" ? "amount" : "newest" }))}
              >
                <AppIcon name="arrow-up-down" />
                {SORT_LABEL[filters.sort]}
              </Button>
            </div>
          </div>

          <SummaryBand
            metrics={[
              { label: "Total costs", kobo: total, hint: plural(rows.length, "record") },
              { label: "Linked to payouts", kobo: linkedTotal, hint: `${plural(linked.length, "cost")} · ${plural(jobs, "job")}`, tone: "action" },
              { label: "Unlinked", kobo: total - linkedTotal, hint: plural(rows.length - linked.length, "overhead") },
            ]}
          />

          {visible.length === 0 ? (
            <EmptyState
              icon="search"
              title="No matching expenses"
              body="Try a different search or clear the filters."
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    setQuery("");
                    setFilters(NO_FILTERS);
                  }}
                >
                  Clear all filters
                </Button>
              }
            />
          ) : (
            <BorderedTable>
              <TableSection show="desktop">
                <TableHead columns={COLUMNS} labels={["Date", "Description", "Linked to", "Amount", <span className="block text-right">Actions</span>]} />
                {paged.rows.map((r) => (
                  <ExpenseRow key={r.id} view="desktop" row={r} payouts={payouts} source={sourceById.get(r.sourceId)} money={money} onOpen={() => openDetails(r)} setModal={setModal} menu={rowActions(r)} />
                ))}
              </TableSection>
              <TableSection show="tablet">
                <TableHead columns={COLUMNS_MD} labels={["Date", "Description", "Linked to", "Amount", <span className="block text-right">Actions</span>]} />
                {paged.rows.map((r) => (
                  <ExpenseRow key={r.id} view="tablet" row={r} payouts={payouts} source={sourceById.get(r.sourceId)} money={money} onOpen={() => openDetails(r)} setModal={setModal} menu={rowActions(r)} />
                ))}
              </TableSection>
              <TableSection show="mobile">
                {paged.rows.map((r) => (
                  <ExpenseRow key={r.id} view="mobile" row={r} payouts={payouts} source={sourceById.get(r.sourceId)} money={money} onOpen={() => openDetails(r)} setModal={setModal} menu={rowActions(r)} />
                ))}
              </TableSection>
            </BorderedTable>
          )}
          <Pagination page={paged.current} pages={paged.pages} onPage={setPage} />
        </>
      )}

      <ExpenseDialog
        open={modal?.kind === "create"}
        onOpenChange={(o) => !o && close()}
        taxYear={taxYear}
        payouts={payouts}
        sources={sources}
        presetSourceId={filters.source !== "all" ? Number(filters.source) : undefined}
        presetPayoutId={link}
      />
      {modal?.kind === "edit" && (
        <ExpenseDialog
          open
          onOpenChange={(o) => !o && close()}
          taxYear={taxYear}
          payouts={payouts}
          sources={sources}
          expense={modal.row}
          onDelete={() => setModal({ kind: "delete", row: modal.row })}
          onManageReceipts={() => setModal({ kind: "receipts", row: modal.row })}
          focusField={modal.focus}
        />
      )}
      {modal?.kind === "receipts" && (
        <ReceiptsDialog
          open
          onOpenChange={(o) => !o && close()}
          subtitle={`${modal.row.description} · ${longDate(modal.row.date)}`}
          owner={{ expenseId: modal.row.id }}
          onAdd={async (files) => {
            await api.call("updateExpense", { params: { id: modal.row.id }, fields: expenseFields(modal.row) as never, files });
          }}
          onChanged={() => router.invalidate()}
        />
      )}
      <ConfirmDelete
        open={modal?.kind === "delete"}
        onOpenChange={(o) => !o && close()}
        title="Delete expense?"
        body={modal?.kind === "delete" ? expenseDeleteCopy(modal.row, payouts) : ""}
        onConfirm={async () => {
          if (modal?.kind !== "delete") return;
          try {
            await api.call("deleteExpense", { params: { id: modal.row.id } });
            await router.invalidate();
            toast.success("Expense deleted", { description: modal.row.description });
          } catch (err) {
            toast.error("Couldn’t delete expense", { description: errorMessage(err) });
          }
        }}
      />
      <FilterDialog
        open={modal?.kind === "filters"}
        onOpenChange={(o) => !o && close()}
        taxYear={taxYear}
        sources={sources.filter((x) => !x.archived || rows.some((r) => r.sourceId === x.id))}
        categories={categories}
        value={filters}
        onApply={(f) => {
          setFilters(f);
          setPage(1);
          close();
        }}
      />
    </div>
  );
}

function LinkCell({ row, payouts, source }: { row: Expense; payouts: PayoutOption[]; source?: IncomeSource }) {
  const l = linkLabel(row, payouts);
  if (source?.type === "salaried") return <span className="truncate text-caption text-warning">Not deductible</span>;
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-1.5">
      {l.cross ? <DeductedChip year={row.taxYear} /> : <span className="truncate text-caption text-muted-foreground">{l.text}</span>}
    </span>
  );
}

function ExpenseRow({
  view,
  row: r,
  payouts,
  source,
  money,
  onOpen,
  setModal,
  menu,
}: {
  view: "desktop" | "tablet" | "mobile";
  row: Expense;
  payouts: PayoutOption[];
  source?: IncomeSource;
  money: (k: number) => string;
  onOpen: () => void;
  setModal: (m: Modal) => void;
  menu: RowMenu;
}) {
  const name = r.description;
  const title = (
    <button type="button" onClick={onOpen} className="flex min-w-0 flex-col items-start gap-0.5 text-left">
      <span className="max-w-full truncate font-medium text-ink hover:underline">{name}</span>
      <span className="max-w-full truncate text-caption text-muted-foreground">
        {source ? `${source.name} · ` : ""}
        {r.vendor ? `${r.vendor} · ` : ""}
        {CATEGORY_LABEL[r.category] ?? r.category}
      </span>
    </button>
  );
  if (view === "desktop")
    return (
      <TableRow columns={COLUMNS}>
        <span className="text-caption text-muted-foreground">{shortDate(r.date)}</span>
        {title}
        <LinkCell row={r} payouts={payouts} source={source} />
        {r.amount === 0 ? <MissingAmountChip onClick={() => setModal({ kind: "edit", row: r, focus: "amountNaira" })} /> : <span className="tabular-nums">{money(r.amount)}</span>}
        <div className="flex items-center justify-end gap-3.5">
          <RowAction icon="pen-line" onClick={() => setModal({ kind: "edit", row: r })} label={`Edit ${name}`}>
            Edit
          </RowAction>
          <RowAction icon="trash-2" tone="danger" onClick={() => setModal({ kind: "delete", row: r })} label={`Delete ${name}`}>
            Delete
          </RowAction>
        </div>
      </TableRow>
    );
  if (view === "tablet")
    return (
      <TableRow columns={COLUMNS_MD}>
        <span className="text-caption text-muted-foreground">{shortDate(r.date)}</span>
        {title}
        <LinkCell row={r} payouts={payouts} source={source} />
        {r.amount === 0 ? <MissingAmountChip onClick={() => setModal({ kind: "edit", row: r, focus: "amountNaira" })} /> : <span className="tabular-nums">{money(r.amount)}</span>}
        <div className="flex justify-end">
          <ActionsMenu {...menu}>
            <Button variant="outline" size="sm" aria-label={`More actions for ${name}`}>
              More
            </Button>
          </ActionsMenu>
        </div>
      </TableRow>
    );
  const l = linkLabel(r, payouts);
  return (
    <MobileRow>
      <div className="flex items-center justify-between gap-3">
        <span className="truncate text-control font-semibold text-ink">{name}</span>
        <ActionsMenu {...menu}>
          <Button variant="outline" className="w-[72px]" aria-label={`More actions for ${name}`}>
            More
          </Button>
        </ActionsMenu>
      </div>
      <div className="flex items-end justify-between gap-3">
        <span className="text-caption text-muted-foreground">
          {shortDate(r.date)} · {l.cross ? "Cross-year" : l.payout ? l.text : "Unlinked"}
        </span>
        {r.amount === 0 ? <MissingAmountChip onClick={() => setModal({ kind: "edit", row: r, focus: "amountNaira" })} /> : <span className="text-control font-semibold text-ink tabular-nums">{money(r.amount)}</span>}
      </div>
      <Button variant="outline" asChild>
        <Link to="/expenses/$id" params={{ id: String(r.id) }} search={{ year: r.taxYear }}>
          View details and receipts
          <AppIcon name="chevron-right" />
        </Link>
      </Button>
    </MobileRow>
  );
}

function FilterDialog({
  open,
  onOpenChange,
  taxYear,
  sources,
  categories,
  value,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  taxYear: number;
  sources: IncomeSource[];
  categories: string[];
  value: Filters;
  onApply: (f: Filters) => void;
}) {
  const [draft, setDraft] = useState(value);
  return (
    <FormDialog
      open={open}
      onOpenChange={(o) => {
        if (o) setDraft(value);
        onOpenChange(o);
      }}
      title="Filter records"
      subtitle={`Expenses · ${taxYear}`}
      footer={
        <div className="flex justify-end gap-2 border-t border-rule pt-3">
          <Button variant="outline" className="px-3" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button className="px-3.5" onClick={() => onApply(draft)}>
            Show matching records
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <SelectField
          label="Income source"
          value={draft.source}
          onValueChange={(v) => setDraft({ ...draft, source: v })}
          options={[{ value: "all", label: "All sources" }, ...sources.map((x) => ({ value: String(x.id), label: x.name }))]}
        />
        <SelectField
          label="Linked to payout"
          value={draft.linked}
          onValueChange={(v) => setDraft({ ...draft, linked: v as Filters["linked"] })}
          options={[
            { value: "any", label: "Any" },
            { value: "linked", label: "Linked only" },
            { value: "unlinked", label: "Unlinked overheads" },
          ]}
        />
        <SelectField
          label="Category"
          value={draft.category}
          onValueChange={(v) => setDraft({ ...draft, category: v })}
          options={[{ value: "all", label: "All categories" }, ...categories.map((c) => ({ value: c, label: CATEGORY_LABEL[c] ?? c }))]}
        />
        <SelectField
          label="Sort"
          value={draft.sort}
          onValueChange={(v) => setDraft({ ...draft, sort: v as Sort })}
          options={(Object.keys(SORT_LABEL) as Sort[]).map((s) => ({ value: s, label: SORT_LABEL[s] }))}
        />
        <Button variant="outline" onClick={() => setDraft(NO_FILTERS)}>
          Clear all filters
        </Button>
      </div>
    </FormDialog>
  );
}
