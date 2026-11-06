# SimpleTax — Remaining work (updated 2026-11-05, evening)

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

## Done 2026-11-05

- **Income sources (spec §9) built:** migration `0002_income_sources`, sources API
  (`/sources` CRUD, archive, delete-when-empty), `sourceId` required on payslips, payouts and
  expenses, per-source tax (losses floored per source, salaried costs tracked not deducted, tax split
  by contribution), backups v2, exports by source (`sourceIds`) with the full-year-total statement.
  Screens: Income (sources list), source page (`/sources/$id`) with payouts or payslips and expenses,
  Add/Edit source dialog, expense dialog Income source picker, Overview "By income source", export
  dialog Income sources field, nav "Income" replaces Side income + Salary (`/salary` redirects).
- **Flow 12 · Resolve missing amount:** "Add amount" chip → edit dialog with the amount focused.
- **Validation summary + scroll to first error** in every form dialog.
- **Export cancel:** "Cancel" on a generating export; a cancelled export leaves no file behind.
- **Deducted-in year:** stays derived from the payment date; the board's three selects are now a
  read-only "2026 · the year it was paid" line.
- **Board:** Filter records shows the Side income page behind it (1280 / 834 / 390); the expense
  dialog's Expenses backdrop has the header layout of the other pages and correct rows (Contracted
  dev hours ₦155,000 · Lumen Foods, Textbooks ₦75,000 · Weekend tutoring); "Settings › …" subtitles
  use "·" (12). The board is committed; the two backups were deleted.
- **Checks:** `pnpm typecheck && pnpm lint && pnpm build && pnpm check:tax` pass (6 tax checks);
  `scripts/check-api.mts` runs 62 checks (66 seeded with the pre-profiles backup).
  `scripts/seed-demo.mts` seeds a throwaway API with the board's example profile.

## Still open

- [x] **Board rows 04 and 07** (2026-11-06): their Side income and Salary list screens (1280 / 834 /
      390) were deleted; row 10 has the lists. The rows are now "04 PAYOUTS" and "07 PAYSLIPS" and
      hold the dialogs, details pages, receipts and duplicate check.
- [ ] **Backdrops in rows 04 and 07** still show the old Side income / Salary page (old nav with
      Side income + Salary), and the board's Add/Edit payslip dialogs still have Employer and
      Employment type fields, which the app now takes from the source. Redraw them over the row 10
      source pages.
- [ ] **Loss carry-forward** for a freelance source (spec §9 rule 2) — confirm the rule with a tax
      adviser before building.

### Upgrade note for your own data

`data/` still holds the pre-profile database. On first start the API migrates it (old tables
become `legacy_*`, then migration 0002 adds income sources), and **the first profile you create
inherits those records**: payslips are grouped into one salaried source per employer, payouts and
their expenses into a freelance "Side income" you can rename. Backups taken before the upgrade are
in `data/backups/`.
