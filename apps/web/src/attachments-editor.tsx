import { api, fileUrl } from "./api";
import type { Attachment } from "@simple-tax/core";

/**
 * Shows the receipts already on a record with a remove button each, and is
 * placed under the "add more" file input on every edit page.
 */
export function AttachmentEditor({
  attachments,
  onChanged,
}: {
  attachments: Attachment[];
  onChanged: () => void;
}) {
  if (attachments.length === 0) return null;

  const remove = async (id: number) => {
    await api.call("deleteAttachment", { params: { id } });
    onChanged();
  };

  return (
    <div className="sm:col-span-2">
      <p className="mb-2 text-sm font-medium text-neutral-700">Attached receipts</p>
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
        {attachments.map((a) => (
          <li key={a.id} className="group relative">
            <img
              src={fileUrl(a.filename)}
              alt={`${a.originalName} page ${a.pageNumber}`}
              className="aspect-square w-full rounded border border-neutral-200 object-cover"
            />
            <button
              type="button"
              onClick={() => remove(a.id).catch((err) => alert(err instanceof Error ? err.message : String(err)))}
              className="absolute right-1 top-1 hidden rounded bg-white/90 px-2 py-0.5 text-xs text-red-600 shadow group-hover:block print:hidden"
            >
              remove
            </button>
            {a.pageNumber > 1 && (
              <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[10px] text-white">p{a.pageNumber}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export async function loadAttachments(owner: { incomeId?: number; expenseId?: number; employmentId?: number }) {
  return api.call("listAttachments", { query: owner as never });
}
