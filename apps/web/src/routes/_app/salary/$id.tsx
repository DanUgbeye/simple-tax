import { useState } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { api, fileUrl } from "@/api";
import { AppIcon } from "@/components/app-icon";
import { BackLink, Breakdown, CURRENCY_NAMES, DetailCard, DetailFigure, InfoList, MobileActionBar } from "@/components/detail";
import { ActionsDialog, ConfirmDelete, useMoney } from "@/components/kit";
import { PayslipDialog } from "@/components/payslip-dialog";
import { ReceiptsDialog, groupAttachments, receiptMeta } from "@/components/receipts";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/format";
import { useCurrency } from "@/lib/profile-context";
import { payslipNet, salaryFields } from "@/lib/records";

export const Route = createFileRoute("/_app/salary/$id")({
  validateSearch: (search: Record<string, unknown>) => {
    const s: { year?: number } = {};
    if (search.year != null) s.year = Number(search.year);
    return s;
  },
  loader: async ({ params }) => {
    const id = Number(params.id);
    const [row, attachments] = await Promise.all([
      api.call("getSalary", { params: { id } }),
      api.call("listAttachments", { query: { employmentId: id } }),
    ]);
    const existing = await api.call("listSalary", { params: { year: row.taxYear } });
    return { row, attachments, existing };
  },
  component: PayslipDetails,
});

function PayslipDetails() {
  const { row, attachments, existing } = Route.useLoaderData();
  const { year } = Route.useSearch();
  const money = useMoney();
  const currency = useCurrency();
  const router = useRouter();
  const navigate = useNavigate();
  const [modal, setModal] = useState<"edit" | "receipts" | "delete" | "actions" | null>(null);
  const listYear = year ?? row.taxYear;
  const files = groupAttachments(attachments);
  const label = `${row.periodLabel} · ${row.employer}`;

  return (
    <div className="flex flex-col gap-4 pb-24 md:gap-5 md:pb-0">
      <BackLink to="/salary" label="Salary" year={listYear} />

      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1 space-y-1">
          <h1 className="truncate text-title font-semibold tracking-[-0.5px] text-ink">{row.periodLabel}</h1>
          <p className="text-body text-muted-foreground">{row.employer}</p>
        </div>
        <Button className="hidden md:inline-flex" onClick={() => setModal("edit")}>
          <AppIcon name="pen-line" />
          Edit payslip
        </Button>
        <Button variant="ghost" size="icon" aria-label="More payslip actions" onClick={() => setModal("actions")}>
          <AppIcon name="ellipsis" />
        </Button>
      </div>

      <div className="flex flex-col gap-5 lg:flex-row lg:gap-6">
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          <DetailCard>
            <DetailFigure label="Net pay" value={money(payslipNet(row))} note="Gross pay minus PAYE withheld. PAYE counts as tax already paid." />
            <div>
              <Breakdown label="Gross pay" value={money(row.grossPay)} />
              <Breakdown label="PAYE withheld" value={money(row.payeDeducted)} />
              <Breakdown label="Pension" value={money(row.pension)} />
              <Breakdown label="NHF" value={money(row.nhf)} />
              <Breakdown label="NHIS" value={money(row.nhis)} />
            </div>
          </DetailCard>
        </div>

        <div className="flex flex-col gap-5 lg:w-[300px]">
          <DetailCard title="Record information">
            <InfoList
              items={[
                ["Employer", row.employer],
                ["Period", row.periodLabel],
                ["Record year", String(row.taxYear)],
                ["Currency", `${currency} · ${CURRENCY_NAMES[currency] ?? currency}`],
                ...(row.notes ? ([["Notes", row.notes]] as [string, string][]) : []),
              ]}
            />
          </DetailCard>
          <DetailCard title="Payslip files">
            {files.length === 0 ? (
              <p className="text-body text-muted-foreground">No payslip attached.</p>
            ) : (
              <div>
                {files.map((g) => (
                  <a
                    key={g.key}
                    href={fileUrl(g.first.filename)}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-3 border-b border-rule py-3 last:border-b-0 hover:bg-wash/60"
                  >
                    <span className="min-w-0 flex-1 space-y-1">
                      <span className="block truncate text-body font-medium text-ink">{g.name}</span>
                      <span className="block text-caption text-muted-foreground">{receiptMeta(g)}</span>
                    </span>
                    <AppIcon name={g.kind === "pdf" ? "file-text" : "image"} className="text-muted-foreground" />
                  </a>
                ))}
              </div>
            )}
            <Button variant="outline" onClick={() => setModal("receipts")}>
              Manage payslip files
            </Button>
          </DetailCard>
        </div>
      </div>

      <MobileActionBar>
        <Button className="w-full" onClick={() => setModal("edit")}>
          <AppIcon name="pen-line" />
          Edit payslip
        </Button>
      </MobileActionBar>

      <PayslipDialog
        open={modal === "edit"}
        onOpenChange={(o) => !o && setModal(null)}
        taxYear={row.taxYear}
        existing={existing}
        payslip={row}
        onDelete={() => setModal("delete")}
        onManageReceipts={() => setModal("receipts")}
      />
      <ReceiptsDialog
        open={modal === "receipts"}
        onOpenChange={(o) => !o && setModal(null)}
        subtitle={label}
        owner={{ employmentId: row.id }}
        onAdd={async (added) => {
          await api.call("updateSalary", { params: { id: row.id }, fields: salaryFields(row) as never, files: added });
        }}
        onChanged={() => router.invalidate()}
      />
      <ActionsDialog
        open={modal === "actions"}
        onOpenChange={(o) => !o && setModal(null)}
        title="Payslip actions"
        subtitle={label}
        actions={[
          { label: "Edit payslip", icon: "pen-line", onClick: () => setModal("edit") },
          { label: `Manage payslip files · ${files.length}`, icon: "file-text", onClick: () => setModal("receipts") },
          { label: "Delete payslip", icon: "trash-2", tone: "danger", onClick: () => setModal("delete") },
        ]}
      />
      <ConfirmDelete
        open={modal === "delete"}
        onOpenChange={(o) => !o && setModal(null)}
        title="Delete payslip?"
        body={`${label} and attached proof will be removed. Salary totals and withholding credits update. Saved reports remain unchanged. Cannot undo.`}
        onConfirm={async () => {
          try {
            await api.call("deleteSalary", { params: { id: row.id } });
            toast.success("Payslip deleted", { description: label });
            await navigate({ to: "/salary", search: { year: listYear } });
          } catch (err) {
            toast.error("Couldn’t delete payslip", { description: errorMessage(err) });
          }
        }}
      />
    </div>
  );
}
