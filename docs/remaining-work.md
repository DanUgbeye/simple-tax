# SimpleTax — Remaining work (updated 2026-11-04)

Branch `feat/design-alignment`. Everything in the original list is built except the items below.
Rules and as-built notes live in `docs/flows-and-ui.md` (v0.3, decisions D13–D17, §3 "As built").

## Done (for orientation)

- **Design:** every screen rebuilt to the board (`simple-tax-ui.pen`) at 1280 / 834 / 390 — shell,
  Setup (4 steps), Lock, Overview, Side income, Expenses, Salary, Reliefs, Exports, Settings, record
  details pages, all dialogs. Record actions open as anchored menus (D17).
- **Access & data protection (§3):** `users` table, per-profile data key wrapped by passcode and
  recovery code, encrypted record payloads, encrypted receipts and PDFs, in-memory sessions,
  5-tries/30s cooldown, recovery, change passcode, reveal/replace recovery code.
- **Data:** reliefs table (six types, linked expense), employment type, tax-band review, export
  history with server PDFs, encrypted backup/preview/restore (restorable into any profile with
  the backup's passcode or recovery code), reset records, delete profile,
  storage usage, auto-lock. Pre-profile records are imported into the first profile created.
- **Behaviour:** session-wide year, in-app receipt preview, delete confirms (no undo, D16),
  load-failure Retry and loading skeletons.
- **Checks:** `pnpm typecheck && pnpm lint && pnpm build && pnpm check:tax` pass;
  `scripts/check-api.mts` runs 45 end-to-end API checks (49 when seeded with a copy of a
  pre-profiles database).

## Still open

### Board (`simple-tax-ui.pen`) — needs Lemon closed

The board is ~19MB; edits through Lemon hang it, and Lemon saves over the file while it's open, so
these must be done with a script on the JSON **after quitting Lemon** (back up first).

- [ ] Move the **Filter records** dialog from the 03 Overview row to the 04 Side income row.
- [ ] Add a reusable **Select · Default 40 / Touch 44** component and swap the 18 plain-frame
      selects back to instances.
- [ ] Note the build decisions on the board's SPEC row: Inter titles, anchored action menus (D17),
      expense "Paid to" field, payslip pension/NHF/NHIS row, export "Edit scope" flow.
- [ ] Decide whether to commit `simple-tax-ui.pen`; delete `simple-tax-ui.backup-2026-11-03.pen`
      once you've signed off the board.

### Income sources (spec: `docs/flows-and-ui.md` §9)

- [x] Board row **10 · Income sources** (top-level frame beside the board, 2026-11-04): Income list at
      1280 / 834 / 390, freelance source page (desktop + mobile), salaried source page (desktop, with a
      "Not deductible" expense), Add income source dialog, expense dialog with an Income source picker,
      export dialog with an Income sources field and the full-year-total note, Overview "By income source".
- [ ] Review row 10 in Lemon (it was finished by script while Lemon was closed, so it hasn't been
      rendered since the last Lemon save).
- [ ] Build it: data model, migration, API, screens (spec §9).

### Product gaps

- [ ] **Flow 12 · Resolve missing amount** (chip on a record with no amount → edit with the field
      focused) — not built.
- [ ] **Validation summary + scroll to first error** on long forms. Today: native required/format
      checks plus an error toast from the API.
- [ ] **Export cancel** ("Cancel export" while generating) — the board shows it; generation is
      a few hundred ms locally so it isn't wired.
- [ ] **Deducted-in year override** on expenses: the board shows a select; the app derives it from
      the payment date (that is the tax rule). Decide if an override is ever valid.

### Upgrade note for your own data

`data/` still holds the pre-profile database. On first start the API migrates it (old tables
become `legacy_*`), and **the first profile you create inherits those records**. Backups taken
before the upgrade are in `data/backups/`.
