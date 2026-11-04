# SimpleTax — Remaining work (handoff, 2026-11-04)

What's left to make the app match the design board (`simple-tax-ui.pen`) and `docs/flows-and-ui.md`.
Repo: pnpm + turbo monorepo — `apps/web` (TanStack Start, shadcn, Tailwind v4), `apps/api` (NestJS),
`packages/core` (money/tax/schemas), `packages/db` (drizzle + SQLite), `packages/registry` (typed routes).

**Read first:** `docs/flows-and-ui.md` (rules and tokens) and the board rows in `simple-tax-ui.pen`.
Board rows: SPEC → 01 Setup → 02 Lock → 03 Overview → 04 Side income → 05 Exports → 06 Expenses →
07 Salary → 08 Reliefs → 09 Settings. Each row is desktop 1280 / tablet 834 / mobile 390, with the
dialogs beside each screen.

> ⚠️ **Working with the board:** the `.pen` file is ~19MB JSON. Any edit through Lemon's MCP (even a single
> Delete) can hang Lemon for 15+ min. Read it through Lemon one row at a time. For edits, quit
> Lemon and change the JSON with a script, keeping node ids unique and not touching `reusable` components.
> The file is **untracked in git**, so back it up before editing.

---

## 0 · Decisions needed from the user before building

> **Status 2026-11-04:** the user said to carry on with the recommendations, so 0.1–0.3 are taken as
> decided (Inter titles, 40/44 controls, Edit modals). 0.4 is still open.

1. **Page title font:** the doc (§1, §6 PageHeader) says *IBM Plex Mono* titles, but the board and the
   Foundations spec use *Inter 600* titles with Plex Mono only for ALL-CAPS micro-labels. Recommend:
   follow the board (Inter titles).
2. **Control height:** the doc says 36px desktop controls; the board and its tokens use 40px (`control-height`)
   and 44px touch. Recommend 40/44.
3. **Edit flow:** the code uses separate routes (`/income/$id/edit`, …); the board uses **Edit modals** over the
   list. Recommend modals; keep the routes only as deep links, or drop them.
4. **Scope of extras on the board but not in the doc:** backup & restore, auto-lock, change currency,
   delete profile (separate from reset), tax-band verification, export history/delete. Confirm all
   are in v1.
5. **Income Profiles model:** parked in the doc. Do NOT implement unless the user reopens it.

---

## 1 · Design board — remaining fixes (design work, not code)

- [ ] **Filter records dialog is misplaced:** it sits in the 03 Overview row over the Overview page, but its
      subtitle says "Side income · 2026" and Overview has no Filters button. Move it to the 04 Side income row
      over the Side income screen.
- [ ] **No Select component in the library.** 18 select fields (Filter records, Automatic locking,
      Change currency) were turned into plain frames with a `chevron-down` icon. Add a reusable
      `Select · Default 40` / `Select · Touch 44` component and swap them back to instances.
- [ ] **Visual check** in Lemon after the 2026-11-03 cleanup (removed duplicate dialogs, QA sheets, keyboard
      screens, per-screen empty/toast states; unified mono labels). Confirm rows reflow with no gaps.
- [ ] **Update `docs/flows-and-ui.md`** to match the cleaned board: type spec (decision 0.1), control
      height (0.2), the screen list, the flow status table in §4 (still mostly ⬜), and new
      Settings flows (backup/restore, auto-lock, currency change, delete profile, tax verification).
- [ ] Once the user signs off, delete `simple-tax-ui.backup-2026-11-03.pen`, and decide whether to commit the `.pen`.

---

## 2 · Foundations (do first — everything depends on these)

> **Done on `feat/design-alignment`** except where noted. `MetricStat` exists but no screen uses it yet;
> the SummaryBands in §4 should.

- [x] **Fonts:** add `@fontsource/ibm-plex-mono` (500), add `--font-mono` in `@theme`, and add a `.label-mono`
      utility (10px, 500, uppercase, tracking 1.2px, `muted-foreground`). Use it for metric labels, table heads,
      the sidebar `MENU` label, eyebrows, and the recovery code. *(Utility added and used for `MENU`; apply it
      to the other places as each screen is rebuilt.)*
- [x] **Missing tokens** in `apps/web/src/styles.css`: `--color-warning #B45309`, `--color-warning-tint #FDF3E2`.
- [x] **Type scale tokens** from the board: title 28, intro 16, body 14, control 13, caption 12, micro 10.
- [x] **Control sizes:** Button/Input/Select at 40px (desktop) / 44px (touch); radius 6; cards 8.
      *(Use the `h-control` utility; it switches to 44px on `pointer: coarse`. Cards use `rounded-card`.
      The old `inputClass`/`buttonClass` helpers in `src/ui.tsx` still use emerald and 38px; delete them
      as each screen moves to the library components.)*
- [x] **Icons (D7):** nav uses icons outside the approved set (`layout-grid`, `arrow-up-right`, `arrow-down-right`).
      Use `layout-dashboard`, `banknote`, `receipt`, `briefcase`, `shield-check`, `download`, `settings`.
- [x] **Currency (D6):** add `formatMoney(kobo, currency)` to `packages/core/src/money.ts`, with the currency
      taken from the active profile. In the app `formatNaira` is used in only two places: the `Money` component in
      `apps/web/src/ui.tsx` (which every amount goes through) and one string in `routes/_app/settings.tsx`.
      `scripts/check-tax.ts` can keep `formatNaira`. Remove hard-coded "₦" from labels.
- [x] **Two-tier figure component** (`MetricStat`): big digits, with the currency symbol and decimal suffix at about 45% size in secondary.
- [x] **PageHeader:** remove breadcrumbs ("no breadcrumbs" rule), title + description stacked, actions on
      the right (year select + primary CTA). On mobile: the year select + CTA row goes below the header.

## 3 · Access & data protection (doc §3 — currently a stub)

`apps/web/src/lib/auth.ts` keeps profiles in **localStorage with plaintext passcodes**. Replace it with:

- [ ] DB: `users` table (schema in doc §3) + migration; add `user_id` to `income`, `expenses`,
      `employment`, `attachments`, `year_settings` (and the new `reliefs`/`exports` tables).
- [ ] Crypto: per-profile DEK (AES-256-GCM) for sensitive fields; DEK wrapped by a PBKDF2-SHA256 (600k) key from the
      passcode AND from the recovery code; constant-time passcode check.
- [ ] API: `GET/POST /profiles`, `POST /sessions`, `POST /sessions/recover`, `POST /sessions/:id/lock`,
      `POST /profiles/:id/passcode`. Sessions are held in server memory; the web keeps the session id in memory only.
- [ ] Scope every records query by the session's user.
- [ ] Keep the `auth.ts` function signatures (they already mirror the API) so the UI swap is mechanical.

## 4 · Screens — design pass done (2026-11-04, branch `feat/design-alignment`)

Every screen is rebuilt to the board at 1280 / 834 / 390 using the shared kit in
`apps/web/src/components/kit.tsx` (summary band, bordered table sections, dialogs, fields, empty state)
and `components/detail.tsx` (record detail pages). The old `/…/$id/edit` routes are gone: editing is in
modals, and each record has a details page at `/income/$id`, `/expenses/$id`, `/salary/$id`.

- [x] Shell: 240px sidebar ≥1024, 64px icon rail 768–1023, 56px header + 296px nav sheet <768.
      Identity footer signs out (locks). Inactivity auto-lock uses the Settings value.
- [x] 01 Setup — 4 steps; recovery code generated client-side and shown before the profile is created.
- [x] 02 Lock — picker, passcode, recovery, "N attempts left", 30s cooldown after 5 tries.
- [x] 03 Overview — warning strip, summary band, BY SOURCE, TAX SNAPSHOT, first-use and
      estimate-unavailable states. Extra: a "Bands applied" table (kept from the old page).
- [x] 04 Side income — list, filters, sort, search, pagination, record/edit/delete, receipts viewer,
      actions sheet, payout details page.
- [x] 05 Exports — history, Export report dialog, delete saved export; opens the restyled print report.
- [x] 06 Expenses — list with "Deducted in YYYY" chip, record/edit/delete, `?link=<payout>` preselects.
- [x] 07 Salary — list, add/edit/delete payslip, duplicate-period review, payslip details page.
- [x] 08 Reliefs — `/reliefs` with total band, table, add/edit/delete.
- [x] 09 Settings — Profile / Security / Backup & restore / Tax / Reset-or-remove cards and dialogs.

### 4a · Where the UI differs from the board because the data model doesn't match yet

These are the "redo" items: each needs an API/schema change before the screen can match the board exactly.

- **Expense form**: board has Description / Amount / Linked payout / *Deducted in year*. The API requires a
  vendor and has categories, so the form keeps "Paid to" and "Category". "Deducted in" is derived from the
  date (API rule), shown as a hint, not a select.
- **Payslip form**: board has *Employment type*; no such column. Pension / NHF / NHIS are kept (the tax
  maths uses them) as an optional row.
- **Reliefs**: board has free-form relief records with a linked expense and "Create new expense". The
  model only has `year_settings.annualRent` / `lifeAssurance`, so the page shows those two (editable) plus
  pension/NHF/NHIS summed from payslips (read-only). Needs the `reliefs` table from §4 of the old list.
- **Exports**: no export table. History is kept per profile in `localStorage`; the "PDF" is the browser's
  print-to-PDF of `/report`. No generating / failed / retry states, single-year scope only.
- **Settings**: Create/Restore backup, Reset records and "mark bands verified" render disabled with
  "Arrives with the local data update." Delete profile removes the identity only — records are not
  per-profile yet (§3), and the dialog says so.
- **Profile actions** (edit, currency, hint, passcode, recovery, auto-lock, delete) go through new
  functions in the `lib/auth.ts` stub; swap them for API calls with §3.
- **Deletes** follow the board copy ("Cannot undo") — confirm dialog + success toast, no undo toast.
  The doc's 5s-undo rule conflicts with the board; decide which wins.
- **Receipt preview** opens the stored image in a new tab; the board's in-app image/PDF preview,
  upload-failed and can't-preview dialogs are not built (file-type/size rejection is a toast).
- **Year** is still a per-page `?year=` param, not session-wide (§5).

## 6 · Verification

- [ ] `pnpm typecheck && pnpm lint && pnpm build` pass; `pnpm check:tax` and the scripts in `scripts/` still pass.
- [ ] Compare each screen at 1280 / 834 / 390 against its board frame.
- [ ] Relaunch always lands on `/lock` (or `/setup` with no profiles); no session in localStorage.

### Suggested order
Decisions (0) → Foundations (2) → Access backend (3) → Shell → Setup/Lock → Side income →
Expenses → Salary → Reliefs → Overview → Exports → Settings → cross-cutting pass (5) → doc update (1).
