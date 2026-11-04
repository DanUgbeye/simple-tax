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

## 4 · Screens (build to the board, all 3 viewports)

**Shell**
- [ ] Sidebar 240px: Logo, `MENU` mono label, nav (Overview, Side income, Expenses, Salary, Reliefs,
      Exports, Settings), identity block footer (avatar, name, business/"Personal", sign-out).
      Identity menu: Switch profile, Lock now.
- [ ] Tablet 834: 64px icon rail. Mobile 390: 56px header (menu + logo) + 296px nav Sheet.
- [ ] Nav currently points "Reliefs" at `/settings` (TODO in `app-shell.tsx`). Split it into `/reliefs` + `/settings`.

**01 Setup** (`routes/setup.tsx` has 3 steps; the board has 4)
- [ ] ① Profile (name, business?, currency) → ② Passcode → ③ Confirm (mismatch error) → ④ Recovery
      (hint + recovery code in mono + copy + "I've saved it" gate). Step labels on desktop/tablet,
      numbers only on mobile. Logo above a 480px card, top-aligned (72px / 40px mobile).

**02 Lock**
- [ ] Profile picker → passcode pad → recovery (identity block first). Incorrect-passcode error,
      5 attempts → 30s cooldown screen, "Show hint", "Use another profile". Logo above a 400px card.

**03 Overview**
- [ ] Unverified-tax-bands warning strip, SummaryBand (TOTAL INCOME / ESTIMATED TAX / NET KEPT),
      BY SOURCE table with drill-down, TAX SNAPSHOT ledger. States: first use (welcome), estimate unavailable.

**04 Side income**
- [ ] SummaryBand (GROSS RECEIVED / LINKED JOB COSTS / NET KEPT), search + Filters + sort, bordered
      payout table (RECEIVED · CLIENT / PROJECT · GROSS · JOB COSTS · NET KEPT · ACTIONS) with a receipts
      chip, Edit, Delete; mobile cards with actions top-right; pagination; footnote "Gross ≠ net."
- [ ] Record payout / Edit payout modals (Edit has Delete on the left), delete confirm, receipts viewer,
      receipt image/PDF preview, upload failed / can't preview / can't attach / remove receipt,
      payout details + linked expenses + add expense from a payout, Filter records dialog, year popover.

**05 Exports** (missing — new route `/exports`; `routes/_app/report.tsx` is a print-only page)
- [ ] Export history table (DATE · SCOPE+size · YEARS · FORMAT · STATUS · ACTIONS), Export report modal
      (scope radios, include-receipts switch), preview, generating, ready, failed+retry, delete saved export.
- [ ] Real PDF output matching the A4 board layout (+ continuation pages and receipt appendix), plus a
      DB table for export history.

**06 Expenses**
- [ ] SummaryBand (TOTAL COSTS / LINKED TO PAYOUTS / UNLINKED), table (DATE · DESCRIPTION · LINKED TO ·
      AMOUNT · ACTIONS) with a "Deducted in YYYY" chip, Record/Edit/Delete modals (linked payout +
      deducted-in-year selects, receipt dropzone), choose-linked-payout, expense details.

**07 Salary**
- [ ] SummaryBand (GROSS PAY / PAYE WITHHELD / NET PAY), table (PERIOD · EMPLOYER+type · GROSS · PAYE ·
      NET · ACTIONS), "PAYE is credit" footnote, Add/Edit/Delete payslip (employment type, payslip upload),
      payslip details, possible-duplicate warning.

**08 Reliefs** (missing — currently rent/life-assurance inputs on `/settings`)
- [ ] New `reliefs` table + API (type, detail, amount, year, optional linked expense) and feed it into the tax
      calc in `packages/core/src/tax.ts`. Screen: TOTAL RELIEFS CLAIMED band, table (TYPE · DETAIL · AMOUNT ·
      ACTIONS), Add/Edit/Delete relief, linked expense with inline "Create new expense".

**09 Settings** (currently only reliefs inputs)
- [ ] Section cards PROFILE / SECURITY / DATA / TAX as ledgers. Dialogs: edit profile, passcode hint,
      change currency, change passcode, reveal/replace recovery code, automatic locking, backup & restore
      (select, preview, confirm, failed/interrupted), tax verification, reset profile (passcode-gated
      "Erase everything"), delete profile.

## 5 · Cross-cutting behaviour

- [ ] **Bordered table v2** everywhere: 1px rule container, radius 8, padding [8,0], rows 16px inset,
      12px column gap, first row has a top border (desktop/tablet only), last row has no bottom border, and header widths match the row widths.
- [ ] **Deletes** always go through an AlertDialog that names the record and what happens to it, with a 5s **undo toast** (Sonner, already mounted).
      No route uses AlertDialog today.
- [ ] Post-save toast + new row visible; validation summary + scroll to first error; load-failure state with Retry; skeletons while loading.
- [ ] Empty states use the library `EmptyState` under the page header (one component, no per-screen variants).
- [ ] **Year** is session-wide; changing it in one section changes it everywhere.
- [ ] Attachments: image/PDF only, for payouts, expenses and payslips. Share the dropzone + uploaded-files list.

## 6 · Verification

- [ ] `pnpm typecheck && pnpm lint && pnpm build` pass; `pnpm check:tax` and the scripts in `scripts/` still pass.
- [ ] Compare each screen at 1280 / 834 / 390 against its board frame.
- [ ] Relaunch always lands on `/lock` (or `/setup` with no profiles); no session in localStorage.

### Suggested order
Decisions (0) → Foundations (2) → Access backend (3) → Shell → Setup/Lock → Side income →
Expenses → Salary → Reliefs → Overview → Exports → Settings → cross-cutting pass (5) → doc update (1).
