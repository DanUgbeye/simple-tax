import { useState } from "react";
import { createFileRoute, Link, notFound, useNavigate, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { api } from "@/api";
import { AppIcon } from "@/components/app-icon";
import { PayoutDialog } from "@/components/payout-dialog";
import { ReceiptPreview, ReceiptsDialog, groupAttachments, receiptMeta, type ReceiptGroup } from "@/components/receipts";
import { Button } from "@/components/ui/button";
import { ActionsMenu, ConfirmDelete, useMoney } from "@/components/kit";
import { errorMessage, longDate, plural } from "@/lib/format";
import { incomeFields } from "@/lib/records";
import { useCurrency } from "@/lib/profile-context";
import { Breakdown, SourceBackLink, CURRENCY_NAMES, DetailCard as Card, DetailFigure, InfoList, MobileActionBar } from "@/components/detail";

export const Route = createFileRoute("/_app/income/$id")({
  validateSearch: (search: Record<string, unknown>) => {
    const s: { year?: number } = {};
    if (search.year != null) s.year = Number(search.year);
    return s;
  },
  loader: async ({ params }) => {
    const id = Number(params.id);
    const base = await api.call("getIncome", { params: { id } });
    const [rows, attachments, sources] = await Promise.all([
      api.call("listIncome", { params: { year: base.taxYear } }),
      api.call("listAttachments", { query: { incomeId: id } }),
      api.call("listSources"),
    ]);
    const row = rows.find((r) => r.id === id);
    if (!row) throw notFound();
    return { row, attachments, sources };
  },
  component: PayoutDetails,
});

function PayoutDetails() {
  const { row, attachments, sources } = Route.useLoaderData();
  const source = sources.find((x) => x.id === row.sourceId);
  const { year } = Route.useSearch();
  const money = useMoney();
  const currency = useCurrency();
  const router = useRouter();
  const navigate = useNavigate();
  const [modal, setModal] = useState<"edit" | "receipts" | "delete" | null>(null);
  const [viewing, setViewing] = useState<ReceiptGroup | null>(null);
  const listYear = year ?? row.taxYear;
  const files = groupAttachments(attachments);
  const addExpense = () => navigate({ to: "/expenses", search: { year: row.taxYear, link: row.id } });

  return (
    <div className="flex flex-col gap-4 pb-24 md:gap-5 md:pb-0">
      <SourceBackLink sourceId={row.sourceId} label={source?.name ?? "Income"} year={listYear} />

      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1 space-y-1">
          <h1 className="truncate text-title font-semibold tracking-[-0.5px] text-ink">{row.client}</h1>
          <p className="text-body text-muted-foreground">
            {row.description ?? "No description"}
            <span className="md:hidden"> · {longDate(row.date)}</span>
          </p>
        </div>
        <Button className="hidden md:inline-flex" onClick={() => setModal("edit")}>
          <AppIcon name="pen-line" />
          Edit payout
        </Button>
        <ActionsMenu
          title="Payout actions"
          subtitle={`${row.client} · ${longDate(row.date)}`}
          actions={[
              { label: "Edit payout", icon: "pen-line", onClick: () => setModal("edit") },
              { label: `Manage receipts · ${files.length}`, icon: "file-text", onClick: () => setModal("receipts") },
              { label: "Add expense", icon: "plus", onClick: addExpense },
              { label: "Delete payout", icon: "trash-2", tone: "danger", onClick: () => setModal("delete") },
            ]}
        >
          <Button variant="ghost" size="icon" aria-label="More payout actions">
            <AppIcon name="ellipsis" />
          </Button>
        </ActionsMenu>
      </div>

      <div className="flex flex-col gap-5 lg:flex-row lg:gap-6">
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          <Card>
            <DetailFigure label="Net kept" value={money(row.net)} note="Gross minus linked job costs, before personal tax and withholding." />
            <div>
              <Breakdown label="Gross received" value={money(row.grossAmount)} />
              <Breakdown label="Withholding credit" value={money(row.whtDeducted)} />
              <Breakdown label="Linked job costs" value={money(row.linkedTotal)} />
            </div>
          </Card>

          <Card
            title={`Linked expenses · ${row.linkedExpenses.length}`}
            action={
              <Button variant="outline" onClick={addExpense}>
                <AppIcon name="plus" />
                Add expense
              </Button>
            }
          >
            {row.linkedExpenses.length === 0 ? (
              <p className="text-body text-muted-foreground">No job costs linked yet. Add the expenses you paid to deliver this work.</p>
            ) : (
              <div>
                {row.linkedExpenses.map((e) => (
                  <Link
                    key={e.id}
                    to="/expenses/$id"
                    params={{ id: String(e.id) }}
                    search={{ year: e.taxYear }}
                    className="flex items-center gap-3 border-b border-rule py-3 last:border-b-0 hover:bg-wash/60"
                  >
                    <span className="min-w-0 flex-1 space-y-1">
                      <span className="block truncate text-body font-medium text-ink">{e.description}</span>
                      <span className="block text-caption text-muted-foreground">
                        {longDate(e.date)}
                        {row.crossYearExpenseIds.includes(e.id) ? ` · Deducted in ${e.taxYear}` : e.vendor ? ` · ${e.vendor}` : ""}
                      </span>
                    </span>
                    <span className="text-body font-medium text-ink tabular-nums">{money(e.amount)}</span>
                    <AppIcon name="chevron-right" className="text-muted-foreground" />
                  </Link>
                ))}
              </div>
            )}
            <p className="text-caption text-muted-foreground">Linked costs keep their own payment year, even when this payout belongs to {row.taxYear}.</p>
          </Card>
        </div>

        <div className="flex flex-col gap-5 lg:w-[300px]">
          <Card title="Record information">
            <InfoList
              items={[
                ["Client", row.client],
                ["Payment date", longDate(row.date)],
                ["Record year", String(row.taxYear)],
                ["Currency", `${currency} · ${CURRENCY_NAMES[currency] ?? currency}`],
              ]}
            />
          </Card>
          <Card title="Receipts">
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
          </Card>
        </div>
      </div>

      <MobileActionBar>
        <Button className="w-full" onClick={() => setModal("edit")}>
          <AppIcon name="pen-line" />
          Edit payout
        </Button>
      </MobileActionBar>

      <PayoutDialog
        open={modal === "edit"}
        onOpenChange={(o) => !o && setModal(null)}
        taxYear={row.taxYear}
        sourceId={row.sourceId}
        sources={sources}
        payout={row}
        onDelete={() => setModal("delete")}
        onManageReceipts={() => setModal("receipts")}
      />
      <ReceiptPreview group={viewing} onClose={() => setViewing(null)} />
      <ReceiptsDialog
        open={modal === "receipts"}
        onOpenChange={(o) => !o && setModal(null)}
        subtitle={`${row.client} · ${longDate(row.date)}`}
        owner={{ incomeId: row.id }}
        onAdd={async (added) => {
          await api.call("updateIncome", { params: { id: row.id }, fields: incomeFields(row) as never, files: added });
        }}
        onChanged={() => router.invalidate()}
      />
      <ConfirmDelete
        open={modal === "delete"}
        onOpenChange={(o) => !o && setModal(null)}
        title="Delete payout?"
        body={`${row.client}${row.description ? ` · ${row.description}` : ""} and its ${plural(files.length, "receipt")} will be removed. Linked job costs remain as unlinked expenses in their payment years. Cannot undo.`}
        onConfirm={async () => {
          try {
            await api.call("deleteIncome", { params: { id: row.id } });
            toast.success("Payout deleted", { description: row.client });
            await navigate({ to: "/sources/$id", params: { id: String(row.sourceId) }, search: { year: listYear } });
          } catch (err) {
            toast.error("Couldn’t delete payout", { description: errorMessage(err) });
          }
        }}
      />
    </div>
  );
}
