import { resolveYear } from "@/lib/year";
import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import type { Employment } from "@simple-tax/core";
import { toast } from "sonner";
import { api } from "@/api";
import { AppIcon } from "@/components/app-icon";
import { PageHeader } from "@/components/page-header";
import { PayslipDialog } from "@/components/payslip-dialog";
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
  YearSelect,
  useMoney,
} from "@/components/kit";
import { errorMessage, plural } from "@/lib/format";
import { EMPLOYMENT_TYPE_LABEL, paginate, payslipNet, salaryFields } from "@/lib/records";

export const Route = createFileRoute("/_app/salary/")({
  validateSearch: (search: Record<string, unknown>) => {
    const s: { year?: number } = {};
    if (search.year != null) s.year = Number(search.year);
    return s;
  },
  loaderDeps: ({ search: { year } }) => ({ year }),
  loader: async ({ deps }) => {
    const { years } = await api.call("listYears");
    const taxYear = resolveYear(deps.year, years);
    const rows = await api.call("listSalary", { params: { year: taxYear } });
    return { years, taxYear, rows };
  },
  component: SalaryPage,
});

type Sort = "newest" | "oldest" | "gross";
type Filters = { employer: string; sort: Sort };
const NO_FILTERS: Filters = { employer: "all", sort: "newest" };
const SORT_LABEL: Record<Sort, string> = { newest: "Newest first", oldest: "Oldest first", gross: "Highest gross" };
const COLUMNS = "110px minmax(0,1fr) 130px 120px 130px 140px";
const COLUMNS_MD = "90px minmax(0,1fr) 120px 120px 72px";

type RowMenu = { title: string; subtitle: string; actions: ActionItem[] };

type Modal =
  | { kind: "create" }
  | { kind: "edit"; row: Employment }
  | { kind: "receipts"; row: Employment }
  | { kind: "delete"; row: Employment }
  | { kind: "filters" }
  | null;

export const payslipDeleteCopy = (r: Employment) =>
  `${r.periodLabel} · ${r.employer} and attached proof will be removed. Salary totals and withholding credits update. Saved reports remain unchanged. Cannot undo.`;

function SalaryPage() {
  const { years, taxYear, rows } = Route.useLoaderData();
  const money = useMoney();
  const router = useRouter();
  const navigate = useNavigate();
  const [modal, setModal] = useState<Modal>(null);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [page, setPage] = useState(1);
  const close = () => setModal(null);

  const gross = rows.reduce((s, r) => s + r.grossPay, 0);
  const paye = rows.reduce((s, r) => s + r.payeDeducted, 0);
  const employers = useMemo(() => [...new Set(rows.map((r) => r.employer))].sort(), [rows]);

  // Payslips are entered in order; id order is the closest thing to period order.
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows
      .filter(
        (r) =>
          (!q || [r.employer, r.periodLabel, r.notes ?? ""].some((s) => s.toLowerCase().includes(q))) &&
          (filters.employer === "all" || r.employer === filters.employer),
      )
      .sort((a, b) => (filters.sort === "gross" ? b.grossPay - a.grossPay : filters.sort === "oldest" ? a.id - b.id : b.id - a.id));
  }, [rows, query, filters]);
  const paged = paginate(visible, page);

  const openDetails = (r: Employment) => navigate({ to: "/salary/$id", params: { id: String(r.id) }, search: { year: taxYear } });
  const addButton = (
    <Button className="flex-1 md:flex-none" onClick={() => setModal({ kind: "create" })}>
      <AppIcon name="plus" />
      Add payslip
    </Button>
  );

  const rowActions = (row: Employment): RowMenu => ({
    title: "Payslip actions",
    subtitle: `${row.periodLabel} · ${row.employer}`,
    actions: [
            { label: "Edit payslip", icon: "pen-line", onClick: () => setModal({ kind: "edit", row: row }) },
            { label: "Manage payslip files", icon: "file-text", onClick: () => setModal({ kind: "receipts", row: row }) },
            { label: "View details", icon: "eye", onClick: () => openDetails(row) },
            { label: "Delete payslip", icon: "trash-2", tone: "danger", onClick: () => setModal({ kind: "delete", row: row }) },
          ],
  });

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Salary"
        description="Payslips, PAYE withheld, and what employment actually paid you."
        actions={
          <>
            <YearSelect years={years} current={taxYear} />
            {addButton}
          </>
        }
      />

      {rows.length === 0 ? (
        <EmptyState
          icon="briefcase"
          title={`No payslips in ${taxYear}`}
          body="Add one row per payslip, or a single row with your annual figures."
          action={addButton}
        />
      ) : (
        <>
          <div className="flex flex-col gap-2 md:flex-row md:items-end md:gap-3">
            <SearchField
              label="Search payslips"
              placeholder="Search by employer or period"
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
              { label: "Gross pay", kobo: gross, hint: plural(rows.length, "payslip") },
              { label: "PAYE withheld", kobo: paye, hint: "already paid to FIRS" },
              { label: "Net pay", kobo: gross - paye, hint: "after PAYE", tone: "action" },
            ]}
          />

          {visible.length === 0 ? (
            <EmptyState
              icon="search"
              title="No matching payslips"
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
                <TableHead columns={COLUMNS} labels={["Period", "Employer", "Gross", "PAYE", "Net", <span className="block text-right">Actions</span>]} />
                {paged.rows.map((r) => (
                  <PayslipRow key={r.id} view="desktop" row={r} money={money} onOpen={() => openDetails(r)} setModal={setModal} menu={rowActions(r)} />
                ))}
              </TableSection>
              <TableSection show="tablet">
                <TableHead columns={COLUMNS_MD} labels={["Period", "Employer", "Gross", "Net", <span className="block text-right">Actions</span>]} />
                {paged.rows.map((r) => (
                  <PayslipRow key={r.id} view="tablet" row={r} money={money} onOpen={() => openDetails(r)} setModal={setModal} menu={rowActions(r)} />
                ))}
              </TableSection>
              <TableSection show="mobile">
                {paged.rows.map((r) => (
                  <PayslipRow key={r.id} view="mobile" row={r} money={money} onOpen={() => openDetails(r)} setModal={setModal} menu={rowActions(r)} />
                ))}
              </TableSection>
            </BorderedTable>
          )}
          <Footnote lead="PAYE is credit.">Tax already withheld by your employer counts against your final bill.</Footnote>
          <Pagination page={paged.current} pages={paged.pages} onPage={setPage} />
        </>
      )}

      <PayslipDialog
        open={modal?.kind === "create"}
        onOpenChange={(o) => !o && close()}
        taxYear={taxYear}
        existing={rows}
        onViewExisting={(r) => openDetails(r)}
      />
      {modal?.kind === "edit" && (
        <PayslipDialog
          open
          onOpenChange={(o) => !o && close()}
          taxYear={taxYear}
          existing={rows}
          payslip={modal.row}
          onDelete={() => setModal({ kind: "delete", row: modal.row })}
          onManageReceipts={() => setModal({ kind: "receipts", row: modal.row })}
        />
      )}
      {modal?.kind === "receipts" && (
        <ReceiptsDialog
          open
          onOpenChange={(o) => !o && close()}
          subtitle={`${modal.row.periodLabel} · ${modal.row.employer}`}
          owner={{ employmentId: modal.row.id }}
          onAdd={async (files) => {
            await api.call("updateSalary", { params: { id: modal.row.id }, fields: salaryFields(modal.row) as never, files });
          }}
          onChanged={() => router.invalidate()}
        />
      )}
      <ConfirmDelete
        open={modal?.kind === "delete"}
        onOpenChange={(o) => !o && close()}
        title="Delete payslip?"
        body={modal?.kind === "delete" ? payslipDeleteCopy(modal.row) : ""}
        onConfirm={async () => {
          if (modal?.kind !== "delete") return;
          try {
            await api.call("deleteSalary", { params: { id: modal.row.id } });
            await router.invalidate();
            toast.success("Payslip deleted", { description: `${modal.row.periodLabel} · ${modal.row.employer}` });
          } catch (err) {
            toast.error("Couldn’t delete payslip", { description: errorMessage(err) });
          }
        }}
      />
      <FilterDialog
        open={modal?.kind === "filters"}
        onOpenChange={(o) => !o && close()}
        taxYear={taxYear}
        employers={employers}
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

function PayslipRow({
  view,
  row: r,
  money,
  onOpen,
  setModal,
  menu,
}: {
  view: "desktop" | "tablet" | "mobile";
  row: Employment;
  money: (k: number) => string;
  onOpen: () => void;
  setModal: (m: Modal) => void;
  menu: RowMenu;
}) {
  const label = `${r.periodLabel} · ${r.employer}`;
  const employer = (
    <button type="button" onClick={onOpen} className="flex min-w-0 flex-col items-start gap-0.5 text-left">
      <span className="max-w-full truncate font-medium text-ink hover:underline">{r.employer}</span>
      <span className="max-w-full truncate text-caption text-muted-foreground">
        {EMPLOYMENT_TYPE_LABEL[r.employmentType] ?? r.employmentType}
        {r.notes ? ` · ${r.notes}` : ""}
      </span>
    </button>
  );
  if (view === "desktop")
    return (
      <TableRow columns={COLUMNS}>
        <span>{r.periodLabel}</span>
        {employer}
        <span className="tabular-nums">{money(r.grossPay)}</span>
        <span className="tabular-nums">{money(r.payeDeducted)}</span>
        <span className="font-medium tabular-nums">{money(payslipNet(r))}</span>
        <div className="flex items-center justify-end gap-3.5">
          <RowAction icon="pen-line" onClick={() => setModal({ kind: "edit", row: r })} label={`Edit ${label}`}>
            Edit
          </RowAction>
          <RowAction icon="trash-2" tone="danger" onClick={() => setModal({ kind: "delete", row: r })} label={`Delete ${label}`}>
            Delete
          </RowAction>
        </div>
      </TableRow>
    );
  if (view === "tablet")
    return (
      <TableRow columns={COLUMNS_MD}>
        <span>{r.periodLabel}</span>
        {employer}
        <span className="tabular-nums">{money(r.grossPay)}</span>
        <span className="font-medium tabular-nums">{money(payslipNet(r))}</span>
        <div className="flex justify-end">
          <ActionsMenu {...menu}>
            <Button variant="outline" size="sm" aria-label={`More actions for ${label}`}>
              More
            </Button>
          </ActionsMenu>
        </div>
      </TableRow>
    );
  return (
    <MobileRow>
      <div className="flex items-center justify-between gap-3">
        <span className="truncate text-control font-semibold text-ink">{r.periodLabel}</span>
        <ActionsMenu {...menu}>
          <Button variant="outline" className="w-[72px]" aria-label={`More actions for ${label}`}>
            More
          </Button>
        </ActionsMenu>
      </div>
      <p className="text-caption text-muted-foreground">
        {r.employer} · {EMPLOYMENT_TYPE_LABEL[r.employmentType] ?? r.employmentType}
      </p>
      <div className="flex items-end justify-between gap-3">
        <div className="flex flex-col gap-1 text-caption text-muted-foreground">
          <span>Gross {money(r.grossPay)}</span>
          <span>PAYE {money(r.payeDeducted)}</span>
        </div>
        <div className="flex flex-col items-end gap-0.5">
          <span className="text-caption text-muted-foreground">Net pay</span>
          <span className="text-control font-semibold text-ink tabular-nums">{money(payslipNet(r))}</span>
        </div>
      </div>
      <Button variant="outline" asChild>
        <Link to="/salary/$id" params={{ id: String(r.id) }} search={{ year: r.taxYear }}>
          View payslip details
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
  employers,
  value,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  taxYear: number;
  employers: string[];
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
      subtitle={`Salary · ${taxYear}`}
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
          label="Employer"
          value={draft.employer}
          onValueChange={(v) => setDraft({ ...draft, employer: v })}
          options={[{ value: "all", label: "All employers" }, ...employers.map((e) => ({ value: e, label: e }))]}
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
