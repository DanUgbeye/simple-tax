import { useCallback, useEffect, useRef, useState } from "react";
import type { Attachment } from "@simple-tax/core";
import { toast } from "sonner";
import { api, fileUrl } from "@/api";
import { AppIcon } from "./app-icon";
import { Button } from "@/components/ui/button";
import { ConfirmDelete, FileRow, FormDialog, RowAction, fileKind, formatBytes } from "./kit";

export type ReceiptOwner = { incomeId: number } | { expenseId: number } | { employmentId: number };

const ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";
const MAX_BYTES = 10 * 1024 * 1024;

/** A stored file: PDFs are split into one image per page server-side. */
export type ReceiptGroup = { key: string; name: string; kind: "pdf" | "image"; pages: number; size: number; first: Attachment; ids: number[]; files: Attachment[] };

export function groupAttachments(list: Attachment[]): ReceiptGroup[] {
  const groups = new Map<string, ReceiptGroup>();
  for (const a of [...list].sort((x, y) => x.id - y.id)) {
    // a new page 1 starts a new upload even if the name repeats
    const base = a.originalName;
    let key = base;
    let n = 1;
    while (groups.has(key) && a.pageNumber === 1) key = `${base}#${++n}`;
    if (a.pageNumber > 1) {
      const existing = [...groups.values()].reverse().find((g) => g.name === base);
      if (existing) {
        existing.pages++;
        existing.size += a.sizeBytes;
        existing.ids.push(a.id);
        existing.files.push(a);
        continue;
      }
    }
    groups.set(key, { key, name: base, kind: fileKind(base), pages: 1, size: a.sizeBytes, first: a, ids: [a.id], files: [a] });
  }
  return [...groups.values()];
}

export function receiptMeta(g: ReceiptGroup) {
  return g.kind === "pdf"
    ? `PDF · ${formatBytes(g.size)}${g.pages > 1 ? ` · ${g.pages} pages` : ""}`
    : `Image · ${formatBytes(g.size)}`;
}

/** Rejects anything that isn't an image/PDF under 10 MB, with a toast per file. */
export function acceptFiles(files: FileList | File[]): File[] {
  const ok: File[] = [];
  for (const f of Array.from(files)) {
    if (!ACCEPT.split(",").includes(f.type)) {
      toast.error("File can’t be attached", { description: `${f.name} isn’t a JPEG, PNG, WebP or PDF.` });
    } else if (f.size > MAX_BYTES) {
      toast.error("File can’t be attached", { description: `${f.name} is over 10 MB.` });
    } else ok.push(f);
  }
  return ok;
}

export function useAttachments(owner: ReceiptOwner | null, enabled = true) {
  const [items, setItems] = useState<Attachment[] | null>(null);
  const key = owner ? JSON.stringify(owner) : "";
  const reload = useCallback(async () => {
    if (!key) return;
    setItems(await api.call("listAttachments", { query: JSON.parse(key) as never }));
  }, [key]);
  useEffect(() => {
    if (enabled) reload().catch(() => setItems([]));
  }, [enabled, reload]);
  return { items, reload };
}

/** Files chosen in a create/edit form before saving (board "Uploads"). */
export function PendingFiles({ files, onChange }: { files: File[]; onChange: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const pick = (
    <input
      ref={input}
      type="file"
      multiple
      accept={ACCEPT}
      className="hidden"
      onChange={(e) => {
        if (e.target.files) onChange([...files, ...acceptFiles(e.target.files)]);
        e.target.value = "";
      }}
    />
  );
  if (files.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-card border border-rule bg-wash p-5 text-center">
        {pick}
        <button type="button" onClick={() => input.current?.click()} className="flex h-11 items-center gap-1.5 text-control font-medium text-action">
          <AppIcon name="upload" />
          Choose files
        </button>
        <p className="text-caption text-muted-foreground">JPEG, PNG, WebP or PDF · up to 10 MB each</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {pick}
      <div>
        {files.map((f, i) => (
          <FileRow
            key={`${f.name}-${i}`}
            name={f.name}
            kind={fileKind(f.name, f.type)}
            meta={`${formatBytes(f.size)} · ${fileKind(f.name, f.type) === "pdf" ? "PDF" : "Image"}`}
            actions={
              <>
                <AppIcon name="circle-check" className="size-3.5 text-action" />
                <RowAction icon="trash-2" tone="danger" onClick={() => onChange(files.filter((_, j) => j !== i))}>
                  Remove
                </RowAction>
              </>
            }
          />
        ))}
      </div>
      <button
        type="button"
        onClick={() => input.current?.click()}
        className="flex items-center justify-center gap-2 rounded-md border border-rule px-3 py-2 text-caption font-medium text-action hover:bg-wash"
      >
        <AppIcon name="upload" className="size-3.5" />
        Add another file
      </button>
    </div>
  );
}

/** Receipts viewer (board "Receipts viewer open"): view, remove, add. */
export function ReceiptsDialog({
  open,
  onOpenChange,
  subtitle,
  owner,
  onAdd,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subtitle: string;
  owner: ReceiptOwner;
  /** Uploads more files to the record (re-saves it with the files attached). */
  onAdd: (files: File[]) => Promise<void>;
  onChanged?: () => void;
}) {
  const { items, reload } = useAttachments(owner, open);
  const [removing, setRemoving] = useState<ReceiptGroup | null>(null);
  const [viewing, setViewing] = useState<ReceiptGroup | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const groups = items ? groupAttachments(items) : [];

  return (
    <>
      <FormDialog
        open={open}
        onOpenChange={onOpenChange}
        title="Receipts"
        subtitle={subtitle}
        width={440}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" className="px-3" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button className="px-3.5" onClick={() => onOpenChange(false)}>
              <AppIcon name="check" />
              Done
            </Button>
          </div>
        }
      >
        {items === null ? (
          <p className="py-4 text-body text-muted-foreground">Loading receipts…</p>
        ) : groups.length === 0 ? (
          <p className="py-4 text-body text-muted-foreground">No receipts attached yet.</p>
        ) : (
          <div>
            {groups.map((g) => (
              <FileRow
                key={g.key}
                name={g.name}
                kind={g.kind}
                meta={receiptMeta(g)}
                actions={
                  <>
                    <RowAction icon="eye" onClick={() => setViewing(g)}>
                      View
                    </RowAction>
                    <RowAction icon="trash-2" tone="danger" onClick={() => setRemoving(g)}>
                      Remove
                    </RowAction>
                  </>
                }
              />
            ))}
          </div>
        )}
        <input
          ref={input}
          type="file"
          multiple
          accept={ACCEPT}
          className="hidden"
          onChange={async (e) => {
            const files = e.target.files ? acceptFiles(e.target.files) : [];
            e.target.value = "";
            if (files.length === 0) return;
            setBusy(true);
            try {
              await onAdd(files);
              await reload();
              onChanged?.();
              toast.success(files.length === 1 ? "Receipt added" : `${files.length} receipts added`);
            } catch (err) {
              toast.error("Upload failed", { description: err instanceof Error ? err.message : String(err) });
            } finally {
              setBusy(false);
            }
          }}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className="flex items-center justify-center gap-2 rounded-md border border-rule px-3 py-2.5 text-caption font-medium text-action hover:bg-wash disabled:opacity-50"
        >
          <AppIcon name="upload" className="size-[15px]" />
          {busy ? "Uploading…" : "Add receipt"}
        </button>
      </FormDialog>
      <ReceiptPreview group={viewing} onClose={() => setViewing(null)} />
      <ConfirmDelete
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Remove receipt?"
        confirmLabel="Remove"
        body={`${removing?.name ?? "This file"} will be removed from this record. The record and its amounts stay as they are.`}
        onConfirm={async () => {
          if (!removing) return;
          for (const id of removing.ids) await api.call("deleteAttachment", { params: { id } });
          await reload();
          onChanged?.();
          toast.success("Receipt removed");
        }}
      />
    </>
  );
}

/**
 * Receipt preview (board "Image/PDF receipt preview"): one page at a time,
 * PDFs paged. Files are decrypted by the API for this session only.
 */
export function ReceiptPreview({ group, onClose }: { group: ReceiptGroup | null; onClose: () => void }) {
  const [page, setPage] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setPage(0);
    setFailed(false);
  }, [group]);
  const file = group?.files[page];
  return (
    <FormDialog
      open={group !== null}
      onOpenChange={(o) => !o && onClose()}
      title={group?.name ?? "Receipt"}
      subtitle={group ? receiptMeta(group) : undefined}
      width={640}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          {group && group.files.length > 1 ? (
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={page === 0} onClick={() => { setPage(page - 1); setFailed(false); }}>
                Previous
              </Button>
              <span className="text-caption text-muted-foreground">
                Page {page + 1} of {group.files.length}
              </span>
              <Button variant="outline" size="sm" disabled={page >= group.files.length - 1} onClick={() => { setPage(page + 1); setFailed(false); }}>
                Next
              </Button>
            </div>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            {file && (
              <Button variant="outline" asChild>
                <a href={fileUrl(file.filename)} target="_blank" rel="noreferrer">
                  <AppIcon name="external-link" />
                  Open
                </a>
              </Button>
            )}
            <Button onClick={onClose}>Done</Button>
          </div>
        </div>
      }
    >
      <div className="flex min-h-[240px] items-center justify-center overflow-hidden rounded-card border border-rule bg-wash">
        {file && !failed ? (
          <img
            key={file.filename}
            src={fileUrl(file.filename)}
            alt={`${group?.name} page ${page + 1}`}
            onError={() => setFailed(true)}
            className="max-h-[60dvh] w-auto max-w-full object-contain"
          />
        ) : (
          <div className="flex flex-col items-center gap-2 p-6 text-center">
            <AppIcon name="file-x" className="size-8 text-muted-foreground" />
            <p className="text-body font-semibold text-ink">Can’t preview this file</p>
            <p className="text-caption text-muted-foreground">It may be damaged, or this window was locked. Unlock and try again.</p>
          </div>
        )}
      </div>
    </FormDialog>
  );
}
