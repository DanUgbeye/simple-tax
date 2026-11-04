import { resolveYear } from "@/lib/year";
import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import type { IncomeWithCosts } from "@simple-tax/core";
import { toast } from "sonner";
import { api } from "@/api";
import { AppIcon } from "@/components/app-icon";
import { PageHeader } from "@/components/page-header";
import { PayoutDialog } from "@/components/payout-dialog";
import { ReceiptsDialog } from "@/components/receipts";
import { Button } from "@/components/ui/button";
import {
  ActionsMenu,
  type ActionItem,
  BorderedTable,
  ConfirmDelete,
  EmptyState,
  Footnote,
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
  TableTitle,
  YearSelect,
  useMoney,
} from "@/components/kit";
import { errorMessage, longDate, plural, shortDate } from "@/lib/format";
import { incomeFields, paginate } from "@/lib/records";
import { useCurrency } from "@/lib/profile-context";

export const Route = createFileRoute("/_app/income/")({
  validateSearch: (search: Record<string, unknown>) => {
    const s: { year?: number } = {};
    if (search.year != null) s.year = Number(search.year);
    return s;
  },
  loaderDeps: ({ search: { year } }) => ({ year }),
  loader: async ({ deps }) => {
    const { years } = await api.call("listYears");
    const taxYear = resolveYear(deps.year, years);
    const rows = await api.call("listIncome", { params: { year: taxYear } });
    return { years, taxYear, rows };
  },
  component: IncomePage,
});

type Sort = "newest" | "oldest" | "gross";
type Filters = { client: string; receipts: "any" | "attached" | "missing"; linked: "any" | "linked" | "none"; sort: Sort };
const NO_FILTERS: Filters = { client: "all", receipts: "any", linked: "any", sort: "newest" };
const SORT_LABEL: Record<Sort, string> = { newest: "Newest first", oldest: "Oldest first", gross: "Highest gross" };

const COLUMNS = "90px minmax(0,1fr) 150px 140px 140px 230px";
const COLUMNS_MD = "72px minmax(0,1fr) 120px 120px 150px";

type RowMenu = { title: string; subtitle: string; actions: ActionItem[] };

type Modal =
  | { kind: "create" }
  | { kind: "edit"; row: IncomeWithCosts }
  | { kind: "receipts"; row: IncomeWithCosts }
  | { kind: "delete"; row: IncomeWithCosts }
  | { kind: "filters" }
  | null;

function IncomePage() {
  const { years, taxYear, rows } = Route.useLoaderData();
  const money = useMoney();
  const currency = useCurrency();
  const router = useRouter();
  const navigate = useNavigate();
  const [modal, setModal] = useState<Modal>(null);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [page, setPage] = useState(1);
  const close = () => setModal(null);

  const gross = rows.reduce((s, r) => s + r.grossAmount, 0);
  const costs = rows.reduce((s, r) => s + r.linkedTotal, 0);
  const clients = useMemo(() => [...new Set(rows.map((r) => r.client))].sort(), [rows]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = rows.filter(
      (r) =>
        (!q || r.client.toLowerCase().includes(q) || (r.description ?? "").toLowerCase().includes(q)) &&
        (filters.client === "all" || r.client === filters.client) &&
        (filters.receipts === "any" || (filters.receipts === "attached") === r.attachmentCount > 0) &&
        (filters.linked === "any" || (filters.linked === "linked") === r.linkedExpenses.length > 0),
    );
    return list.sort((a, b) =>
      filters.sort === "gross" ? b.grossAmount - a.grossAmount : filters.sort === "oldest" ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date),
    );
  }, [rows, query, filters]);
  const paged = paginate(visible, page);
  const filtered = query !== "" || JSON.stringify({ ...filters, sort: "newest" }) !== JSON.stringify(NO_FILTERS);

  const openDetails = (r: IncomeWithCosts) => navigate({ to: "/income/$id", params: { id: String(r.id) }, search: { year: taxYear } });
  const recordButton = (
    <Button className="flex-1 md:flex-none" onClick={() => setModal({ kind: "create" })}>
      <AppIcon name="plus" />
      Record payout
    </Button>
  );

  const rowActions = (row: IncomeWithCosts): RowMenu => ({
    title: "Payout actions",
    subtitle: `${row.client} · ${longDate(row.date)}`,
    actions: [
            { label: "Edit payout", icon: "pen-line", onClick: () => setModal({ kind: "edit", row: row }) },
            { label: `Manage receipts · ${row.attachmentCount}`, icon: "file-text", onClick: () => setModal({ kind: "receipts", row: row }) },
            { label: `View linked expenses · ${row.linkedExpenses.length}`, icon: "receipt", onClick: () => openDetails(row) },
            { label: "Add expense", icon: "plus", onClick: () => navigate({ to: "/expenses", search: { year: taxYear, link: row.id } }) },
            { label: "Delete payout", icon: "trash-2", tone: "danger", onClick: () => setModal({ kind: "delete", row: row }) },
          ],
  });

  return (
    <div className="flex flex-col gap-5 lg:gap-7">
      <PageHeader
        title="Side income"
        description="Every payout. Every job cost. A clearer picture of what you kept."
        actions={
          <>
            <YearSelect years={years} current={taxYear} />
            {recordButton}
          </>
        }
      />

      {rows.length === 0 ? (
        <EmptyState
          icon="banknote"
          title={`No payouts in ${taxYear}`}
          body="Client payments will appear here once you record them."
          action={recordButton}
        />
      ) : (
        <>
          <div className="flex flex-col gap-2 md:flex-row md:items-end md:gap-3">
            <SearchField
              label="Search payouts"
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
                onClick={() => setFilters((f) => ({ ...f, sort: f.sort === "newest" ? "oldest" : f.sort === "oldest" ? "gross" : "newest" }))}
              >
                <AppIcon name="arrow-up-down" />
                {SORT_LABEL[filters.sort]}
              </Button>
            </div>
          </div>

          <SummaryBand
            metrics={[
              { label: "Gross received", kobo: gross, hint: plural(rows.length, "payout") },
              { label: "Linked job costs", kobo: costs, hint: "Costs across all payment years" },
              { label: "Net kept", kobo: gross - costs, hint: "Before personal tax", tone: "action" },
            ]}
          />

          <TableTitle title="Payout history" count={visible.length} note={`Amounts in ${currency}`} />
          <Footnote lead="Gross ≠ net.">Record full payouts, then link job expenses. Costs reduce tax in their payment year.</Footnote>

          {visible.length === 0 ? (
            <EmptyState
              icon="search"
              title="No matching payouts"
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
                <TableHead columns={COLUMNS} labels={["Received", "Client / project", "Gross", "Job costs", "Net kept", <span className="block text-right">Actions</span>]} />
                {paged.rows.map((r) => (
                  <PayoutRow key={r.id} view="desktop" row={r} money={money} onOpen={() => openDetails(r)} setModal={setModal} menu={rowActions(r)} />
                ))}
              </TableSection>
              <TableSection show="tablet">
                <TableHead columns={COLUMNS_MD} labels={["Received", "Client / project", "Gross", "Net kept", <span className="block text-right">Actions</span>]} />
                {paged.rows.map((r) => (
                  <PayoutRow key={r.id} view="tablet" row={r} money={money} onOpen={() => openDetails(r)} setModal={setModal} menu={rowActions(r)} />
                ))}
              </TableSection>
              <TableSection show="mobile">
                {paged.rows.map((r) => (
                  <PayoutRow key={r.id} view="mobile" row={r} money={money} onOpen={() => openDetails(r)} setModal={setModal} menu={rowActions(r)} />
                ))}
              </TableSection>
            </BorderedTable>
          )}
          <Pagination page={paged.current} pages={paged.pages} onPage={setPage} />
          {filtered && visible.length > 0 && (
            <p className="text-caption text-muted-foreground">
              Showing {visible.length} of {rows.length} payouts.
            </p>
          )}
        </>
      )}

      <PayoutDialog open={modal?.kind === "create"} onOpenChange={(o) => !o && close()} taxYear={taxYear} />
      {modal?.kind === "edit" && (
        <PayoutDialog
          open
          onOpenChange={(o) => !o && close()}
          taxYear={taxYear}
          payout={modal.row}
          onDelete={() => setModal({ kind: "delete", row: modal.row })}
          onManageReceipts={() => setModal({ kind: "receipts", row: modal.row })}
        />
      )}
      {modal?.kind === "receipts" && (
        <ReceiptsDialog
          open
          onOpenChange={(o) => !o && close()}
          subtitle={`${modal.row.client} · ${longDate(modal.row.date)}`}
          owner={{ incomeId: modal.row.id }}
          onAdd={async (files) => {
            await api.call("updateIncome", { params: { id: modal.row.id }, fields: incomeFields(modal.row) as never, files });
          }}
          onChanged={() => router.invalidate()}
        />
      )}
      <ConfirmDelete
        open={modal?.kind === "delete"}
        onOpenChange={(o) => !o && close()}
        title="Delete payout?"
        body={
          modal?.kind === "delete"
            ? `${modal.row.client}${modal.row.description ? ` · ${modal.row.description}` : ""} and its receipts will be removed. Linked job costs remain as unlinked expenses in their payment years. Totals update; saved reports remain older snapshots. Cannot undo.`
            : ""
        }
        onConfirm={async () => {
          if (modal?.kind !== "delete") return;
          try {
            await api.call("deleteIncome", { params: { id: modal.row.id } });
            await router.invalidate();
            toast.success("Payout deleted", { description: modal.row.client });
          } catch (err) {
            toast.error("Couldn’t delete payout", { description: errorMessage(err) });
          }
        }}
      />
      <FilterDialog
        open={modal?.kind === "filters"}
        onOpenChange={(o) => !o && close()}
        taxYear={taxYear}
        clients={clients}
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

function PayoutRow({
  view,
  row: r,
  money,
  onOpen,
  setModal,
  menu,
}: {
  view: "desktop" | "tablet" | "mobile";
  row: IncomeWithCosts;
  money: (k: number) => string;
  onOpen: () => void;
  setModal: (m: Modal) => void;
  menu: RowMenu;
}) {
  const client = (
    <button type="button" onClick={onOpen} className="flex min-w-0 flex-col items-start gap-0.5 text-left">
      <span className="max-w-full truncate font-medium text-ink hover:underline">{r.client}</span>
      {r.description && <span className="max-w-full truncate text-caption text-muted-foreground">{r.description}</span>}
    </button>
  );
  const actions = (
    <div className="flex items-center justify-end gap-3.5">
      <RowAction icon="file-text" tone="muted" onClick={() => setModal({ kind: "receipts", row: r })} label={`Receipts for ${r.client}`}>
        {r.attachmentCount === 0 ? "No receipts" : plural(r.attachmentCount, "receipt")}
      </RowAction>
      <RowAction icon="pen-line" onClick={() => setModal({ kind: "edit", row: r })} label={`Edit ${r.client}`}>
        Edit
      </RowAction>
      <RowAction icon="trash-2" tone="danger" onClick={() => setModal({ kind: "delete", row: r })} label={`Delete ${r.client}`}>
        Delete
      </RowAction>
    </div>
  );
  if (view === "desktop")
    return (
      <TableRow columns={COLUMNS}>
        <span>{shortDate(r.date)}</span>
        {client}
        <span className="font-medium tabular-nums">{money(r.grossAmount)}</span>
        <span className="font-medium tabular-nums">{money(r.linkedTotal)}</span>
        <span className="font-medium tabular-nums">{money(r.net)}</span>
        {actions}
      </TableRow>
    );
  if (view === "tablet")
    return (
      <TableRow columns={COLUMNS_MD}>
        <span>{shortDate(r.date)}</span>
        {client}
        <span className="font-medium tabular-nums">{money(r.grossAmount)}</span>
        <span className="font-medium tabular-nums">{money(r.net)}</span>
        <div className="flex justify-end">
          <ActionsMenu {...menu}>
            <Button variant="outline" size="sm" aria-label={`More actions for ${r.client}`}>
              More
            </Button>
          </ActionsMenu>
        </div>
      </TableRow>
    );
  return (
      <MobileRow>
        <div className="flex items-center justify-between gap-3">
          <span className="truncate text-control font-semibold text-ink">{r.client}</span>
          <ActionsMenu {...menu}>
            <Button variant="outline" className="w-[72px]" aria-label={`More actions for ${r.client}`}>
              More
            </Button>
          </ActionsMenu>
        </div>
        <p className="text-caption text-muted-foreground">
          {shortDate(r.date)}
          {r.description ? ` · ${r.description}` : ""}
        </p>
        <div className="flex items-end justify-between gap-3">
          <div className="flex flex-col gap-1 text-caption text-muted-foreground">
            <span>Gross {money(r.grossAmount)}</span>
            <span>Costs {money(r.linkedTotal)}</span>
          </div>
          <div className="flex flex-col items-end gap-0.5">
            <span className="text-caption text-muted-foreground">Net kept</span>
            <span className="text-control font-semibold text-ink tabular-nums">{money(r.net)}</span>
          </div>
        </div>
        <Button variant="outline" asChild>
          <Link to="/income/$id" params={{ id: String(r.id) }} search={{ year: r.taxYear }}>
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
  clients,
  value,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  taxYear: number;
  clients: string[];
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
      subtitle={`Side income · ${taxYear}`}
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
          label="Client"
          value={draft.client}
          onValueChange={(v) => setDraft({ ...draft, client: v })}
          options={[{ value: "all", label: "All clients" }, ...clients.map((c) => ({ value: c, label: c }))]}
        />
        <SelectField
          label="Receipts"
          value={draft.receipts}
          onValueChange={(v) => setDraft({ ...draft, receipts: v as Filters["receipts"] })}
          options={[
            { value: "any", label: "Any" },
            { value: "attached", label: "Attached only" },
            { value: "missing", label: "Missing receipts" },
          ]}
        />
        <SelectField
          label="Linked expenses"
          value={draft.linked}
          onValueChange={(v) => setDraft({ ...draft, linked: v as Filters["linked"] })}
          options={[
            { value: "any", label: "Any" },
            { value: "linked", label: "Has linked expenses" },
            { value: "none", label: "No linked expenses" },
          ]}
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
