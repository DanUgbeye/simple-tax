import { useState } from "react";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { api } from "@/api";
import { AppIcon } from "@/components/app-icon";
import { BackLink, CURRENCY_NAMES, DetailCard, DetailFigure, InfoList, MobileActionBar } from "@/components/detail";
import { ExpenseDialog } from "@/components/expense-dialog";
import { ActionsMenu, ConfirmDelete, useMoney } from "@/components/kit";
import { ReceiptPreview, ReceiptsDialog, groupAttachments, receiptMeta, type ReceiptGroup } from "@/components/receipts";
import { Button } from "@/components/ui/button";
import { DeductedChip, expenseDeleteCopy, linkLabel } from "@/lib/expense-links";
import { errorMessage, longDate } from "@/lib/format";
import { useCurrency } from "@/lib/profile-context";
import { CATEGORY_LABEL, expenseFields } from "@/lib/records";

export const Route = createFileRoute("/_app/expenses/$id")({
  validateSearch: (search: Record<string, unknown>) => {
    const s: { year?: number } = {};
    if (search.year != null) s.year = Number(search.year);
    return s;
  },
  loader: async ({ params }) => {
    const id = Number(params.id);
    const [row, payouts, sources, attachments] = await Promise.all([
      api.call("getExpense", { params: { id } }),
      api.call("allIncomes"),
      api.call("listSources"),
      api.call("listAttachments", { query: { expenseId: id } }),
    ]);
    return { row, payouts, attachments, sources };
  },
  component: ExpenseDetails,
});

function ExpenseDetails() {
  const { row, payouts, attachments, sources } = Route.useLoaderData();
  const { year } = Route.useSearch();
  const money = useMoney();
  const currency = useCurrency();
  const router = useRouter();
  const navigate = useNavigate();
  const [modal, setModal] = useState<"edit" | "receipts" | "delete" | null>(null);
  const [viewing, setViewing] = useState<ReceiptGroup | null>(null);
  const listYear = year ?? row.taxYear;
  const files = groupAttachments(attachments);
  const link = linkLabel(row, payouts);
  const name = row.description;
  const kind = link.payout ? "Job cost" : "Business expense";

  return (
    <div className="flex flex-col gap-4 pb-24 md:gap-5 md:pb-0">
      <BackLink to="/expenses" label="Expenses" year={listYear} />

      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1 space-y-1">
          <h1 className="truncate text-title font-semibold tracking-[-0.5px] text-ink">{name}</h1>
          <p className="text-body text-muted-foreground">
            {kind}
            {row.vendor ? ` · ${row.vendor}` : ""}
            <span className="md:hidden"> · {longDate(row.date)}</span>
          </p>
        </div>
        <Button className="hidden md:inline-flex" onClick={() => setModal("edit")}>
          <AppIcon name="pen-line" />
          Edit expense
        </Button>
        <ActionsMenu
          title="Expense actions"
          subtitle={`${name} · ${longDate(row.date)}`}
          actions={[
              { label: "Edit expense", icon: "pen-line", onClick: () => setModal("edit") },
              { label: `Manage receipts · ${files.length}`, icon: "file-text", onClick: () => setModal("receipts") },
              { label: "Delete expense", icon: "trash-2", tone: "danger", onClick: () => setModal("delete") },
            ]}
        >
          <Button variant="ghost" size="icon" aria-label="More expense actions">
            <AppIcon name="ellipsis" />
          </Button>
        </ActionsMenu>
      </div>

      <div className="flex flex-col gap-5 lg:flex-row lg:gap-6">
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          <DetailCard>
            <DetailFigure
              label="Expense amount"
              value={money(row.amount)}
              note={link.payout ? `Business cost linked to ${link.payout.client}. Payment date determines deduction year.` : "Overhead not tied to one payout. Payment date determines deduction year."}
            />
            {link.cross && (
              <div>
                <DeductedChip year={row.taxYear} />
              </div>
            )}
          </DetailCard>

          <DetailCard title="Linked payout">
            {link.payout ? (
              <Link
                to="/income/$id"
                params={{ id: String(link.payout.id) }}
                search={{ year: link.payout.taxYear }}
                className="flex items-center gap-3 border-b border-rule py-3 hover:bg-wash/60"
              >
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="block truncate text-body font-medium text-ink">{link.payout.client}</span>
                  <span className="block text-caption text-muted-foreground">
                    {longDate(link.payout.date)} · {link.payout.taxYear}
                  </span>
                </span>
                <span className="text-body font-medium text-ink tabular-nums">{money(link.payout.grossAmount)}</span>
                <AppIcon name="chevron-right" className="text-muted-foreground" />
              </Link>
            ) : (
              <p className="text-body text-muted-foreground">Not linked. Link it to a payout if you paid it to deliver that job.</p>
            )}
            <p className="text-caption text-muted-foreground">Linking keeps both records connected without changing their dates or tax years.</p>
          </DetailCard>
        </div>

        <div className="flex flex-col gap-5 lg:w-[300px]">
          <DetailCard title="Record information">
            <InfoList
              items={[
                ["Income source", (() => {
                  const src = sources.find((x) => x.id === row.sourceId);
                  return src ? `${src.name}${src.type === "salaried" ? " · not deductible" : ""}` : "—";
                })()],
                ["Paid to", row.vendor ?? "—"],
                ["Category", CATEGORY_LABEL[row.category] ?? row.category],
                ["Expense date", longDate(row.date)],
                ["Record year", String(row.taxYear)],
                ["Currency", `${currency} · ${CURRENCY_NAMES[currency] ?? currency}`],
              ]}
            />
          </DetailCard>
          <DetailCard title="Receipts">
            {files.length === 0 ? (
              <p className="text-body text-muted-foreground">No receipts attached.</p>
            ) : (
              <div>
                {files.map((g) => (
                  <button
                    type="button"
                    key={g.key}
                    onClick={() => setViewing(g)}
                    className="flex items-center gap-3 border-b border-rule py-3 last:border-b-0 hover:bg-wash/60 w-full text-left"
                  >
                    <span className="min-w-0 flex-1 space-y-1">
                      <span className="block truncate text-body font-medium text-ink">{g.name}</span>
                      <span className="block text-caption text-muted-foreground">{receiptMeta(g)}</span>
                    </span>
                    <AppIcon name={g.kind === "pdf" ? "file-text" : "image"} className="text-muted-foreground" />
                  </button>
                ))}
              </div>
            )}
            <Button variant="outline" onClick={() => setModal("receipts")}>
              Manage receipts
            </Button>
          </DetailCard>
        </div>
      </div>

      <MobileActionBar>
        <Button className="w-full" onClick={() => setModal("edit")}>
          <AppIcon name="pen-line" />
          Edit expense
        </Button>
      </MobileActionBar>

      <ExpenseDialog
        open={modal === "edit"}
        onOpenChange={(o) => !o && setModal(null)}
        taxYear={row.taxYear}
        payouts={payouts}
        sources={sources}
        expense={row}
        onDelete={() => setModal("delete")}
        onManageReceipts={() => setModal("receipts")}
      />
      <ReceiptPreview group={viewing} onClose={() => setViewing(null)} />
      <ReceiptsDialog
        open={modal === "receipts"}
        onOpenChange={(o) => !o && setModal(null)}
        subtitle={`${name} · ${longDate(row.date)}`}
        owner={{ expenseId: row.id }}
        onAdd={async (added) => {
          await api.call("updateExpense", { params: { id: row.id }, fields: expenseFields(row) as never, files: added });
        }}
        onChanged={() => router.invalidate()}
      />
      <ConfirmDelete
        open={modal === "delete"}
        onOpenChange={(o) => !o && setModal(null)}
        title="Delete expense?"
        body={expenseDeleteCopy(row, payouts)}
        onConfirm={async () => {
          try {
            await api.call("deleteExpense", { params: { id: row.id } });
            toast.success("Expense deleted", { description: name });
            await navigate({ to: "/expenses", search: { year: listYear } });
          } catch (err) {
            toast.error("Couldn’t delete expense", { description: errorMessage(err) });
          }
        }}
      />
    </div>
  );
}
