# SimpleTax — Flows & UI Inventory (v0.4)

Source of truth for what we build. Mirrors the design system board (`simple-tax-ui.pen`).
Every screen, flow and component referenced here should trace back to a rule below.

---

## 0 · Locked decisions

| # | Decision |
|---|----------|
| D1 | Desktop navigation is a **sidenav** (shadcn Sidebar), not a top nav. Mobile uses a Sheet menu. |
| D2 | Access = **multi-profile, local-only**. `users` table on the API/DB. Sensitive details are **encrypted** with a per-profile key. |
| D3 | Launch flow: pick a saved **profile** → enter **6-digit passcode** → in. |
| D4 | **Lock on relaunch** (session never persists) + **Sign out** back to the profile picker + **Lock now**. |
| D5 | Recovery without internet: **recovery code** (shown once at setup) + optional plaintext **passcode hint** on the lock screen. No email/SMS/online anything. |
| D6 | **Currency is selected at setup** and stored on the profile; every amount in the app formats with it (NGN default). |
| D7 | **Icon rule (design system):** one icon library only — **Lucide, via Iconify** (`@iconify/react` + `@iconify-json/lucide`, offline collection, no runtime network fetch). Never mix sets, never hand-draw SVGs. On the Pencil board: `lucide` icon nodes only. |
| D8 | Passcode is 6 digits on an OTP-style pad (`input-otp`). |
| D9 | shadcn (new-york) as the primitive layer, themed via Tailwind v4 tokens. Custom components built on top. |
| D10 | Tailwind v4 (already in `apps/web` via `@tailwindcss/vite`). |
| D11 | **Website, not a mobile app.** No native patterns (status bars, app chrome). One product, three responsive views designed explicitly: **Desktop 1280 · Tablet 834 · Mobile web 390**. Every screen is designed at all three sizes before it is coded. |
| D12 | **Design before code.** Nothing gets implemented until its board design (all views + states + modals) exists and is reviewed. |
| D13 | **Page titles are Inter 600** (28px, tracking −0.5). IBM Plex Mono is only for ALL-CAPS micro-labels and codes (follows the board, 2026-11-04). |
| D14 | **Controls are 40px**, **44px on touch** (`pointer: coarse`) — buttons, inputs, selects (follows the board). |
| D15 | **Editing happens in modals over the list.** Each record also has a details page (`/income/$id`, `/expenses/$id`, `/salary/$id`); there are no `/…/edit` routes. |
| D16 | **Deletes confirm, they don't undo.** AlertDialog names the record and the consequences ("Cannot undo"), then a success toast. No 5s undo (board copy wins over the earlier undo rule). |
| D17 | **Record actions open as a menu anchored to their trigger** (row "More", details "…"), never a centred modal. |
| D18 | **Income is organised by income source** (salaried or freelance); every payslip, payout and expense belongs to one. See §9. |
| D19 | **Tax is one calculation on combined income**, split across sources pro rata for display and exports. Losses never cross sources. See §9. |

---

## 1 · Design system rules (hard rules)

### Tokens

| Token | Value | Used for |
|---|---|---|
| `paper` | `#FFFFFF` | Surfaces |
| `ink` | `#181B1F` | Primary text, strong fills |
| `secondary` | `#606068` | Secondary text, inactive nav |
| `rule` | `#E4E4E7` | Borders, dividers, skeletons |
| `wash` | `#F7F7F8` | Subtle fills (notes, cards, sidebar hover) |
| `action` | `#2454DB` | Primary actions, active nav, focus rings, links |
| `action-tint` | `#EDF2FD` | Active nav bg, focus ring wash, info notes |
| `danger` | `#D92D20` | Errors, destructive actions |
| `danger-tint` | `#FEF0EF` | Error chips, error notes |
| `warning` | `#B45309` | Warning alerts (unverified data, estimates) |
| `warning-tint` | `#FDF3E2` | Warning alert backgrounds |

- Type scale (tokens `text-title/intro/body/control/caption/micro`): **title 28** · intro 16 · body 14 · control 13 · caption 12 · micro 10. **Inter** for everything including page titles (600, tracking −0.5); figures tabular. **IBM Plex Mono 500** only for ALL-CAPS micro-labels (`label-mono`: 10px, tracking 1.2) — metric headings, table column heads, `MENU`, eyebrows — and the recovery code.
- Amounts: **two-tier figures** — digits large (44 desktop · 32 tablet · 28 mobile summary; mini figures 14), ₦ symbol and kobo suffix at ≈45% of digit size in `secondary`, baseline-aligned. Tabular numerals, right-aligned in tables. Currency symbol from profile (D6).
- **Compact rhythm (system-wide):** page padding 24/32 desktop · 20/24 tablet · 16 mobile; section gap 20/16/14; table rows 10px (desktop) / 8px (tablet) vertical padding, 13px body / 12px secondary; cards 14–16px padding; nav rows 32px. Dense like an accounting tool — spacing is structure, not air.
- **Header unit:** eyebrow + title + description form ONE tight group (6px internal gaps, 4px on mobile) separated from the page body by a larger break — 28px desktop · 24px tablet · 18–20px mobile. Intra-group space is always smaller than inter-section space. The description stays on every viewport, including tablet and mobile.
- **Table framing:** the last row always carries a bottom rule (tables close); mobile stacked lists open with a top rule on the first item (lists are framed even without a header row).
- Amounts: **tabular numerals, right-aligned** in tables/metrics. Currency symbol from profile (D6).
- Space: 4 base scale (4/8/12/16/24/32). Control radius **6px**, cards **8px**, swatches 8px.
- Controls: **40px** (`h-control`), **44px** on touch. Nav rows: **40px**, 16px icons, 13px/500 labels, 2px gaps. Focus: 1.5px cobalt ring + 3px `#2454DB30` halo.
- Shadows: overlays only (Sheet, Dialog). Rules and wash do the rest.
- One primary action per view. Destructive actions always via AlertDialog confirm.

### Icons (D7)

Lucide only. Standard sizes: **16** (inline with text/controls), **18** (sidenav), **20** (empty states, spec sheet). Approved set (extend deliberately, never improvise):

`layout-dashboard` `banknote` `receipt` `briefcase` `shield-check` `download` `settings` (sections) · `plus` `upload` `save` `pen-line` `trash-2` `file-text` `copy` `check` `x` `chevron-down` `chevron-right` `refresh-cw` `search` `menu` (actions) · `lock` `key-round` `eye` `eye-off` `log-out` `user-round` (access) · `circle-alert` `triangle-alert` `info` `circle-check` `loader-circle` (notes)

---

## 2 · Navigation model

### Desktop — Sidebar (240px)

```
┌────────────────┐
│ ▗S  SimpleTax. │  28px ink lettermark tile + wordmark, pad 24
│ MENU           │  mono caps group label (9.5px)
│ ▢ Overview     │  40px rows, 18px icons, radius 6
│ ▨ Side income  │  active: white pill + 3px cobalt indicator, action text (500)
│ ▧ Expenses     │  inactive: secondary
│ ▤ Salary       │
│ ◇ Reliefs      │
│ ⭳ Exports      │  exports page — composer + history
│ ⚙ Settings     │  profile · security · data · tax
│ ───────────────│
│ (AO) Name      │  identity block: 36px avatar (ink, initials),
│      Personal  │  sub = business name or "Personal"
│        ⇥ Sign out │ standard log-out icon
└────────────────┘
```

- Surface: sidebar `wash`, content `paper` — depth without shadows.
- Compact engineering-tool density (Vercel-informed, not copied): 32px nav rows, 16px icons, 13px/500 labels, tight 2px rhythm, `MENU` caps label. **Settings lives in MENU after Exports** — no bottom group. Identity block stays as the footer.

- Content header pattern per page: Inter title · description · actions right (year Select + primary). No breadcrumbs.
- Tablet (768–1023): 64px icon rail (logo mark, section icons with tooltips, avatar, sign out).
- Collapsible sidebar: v-next; fixed 240 for now.
- Sign out / change passcode / reset live in **Settings** + identity menu.

### Mobile web (390) — header + Sheet

- Website header (56px, bottom rule): `☰ Menu` · `SimpleTax.` **only** — no filters in the header. **No status bar, no native app chrome** (D11).
- **Control row:** the year filter lives in the page body, directly below the header unit, beside the primary CTA — `[ year select | CTA fills remaining width ]`, both 44px. Pages without a CTA (Overview) show the select alone. Desktop/tablet keep the year select in the header actions next to the CTA.
- Sheet slides in with the same section list (44px rows), identity block, Lock now, Sign out at bottom.
- The locked screens (`/setup`, `/lock`) sit **outside** the shell, full-screen `wash`.

### Global state

- **Year** is a cross-cutting lens: every list defaults to the selected year; stored per session (in memory, `lib/year.ts`), not per profile. A `?year=` in the URL wins and becomes the selection.
- **Currency** comes from the profile record and feeds one `formatMoney(kobo, currency)` in `@simple-tax/core` (replaces hardcoded NGN in `formatNaira`).

---

## 3 · Profiles & data protection (D2, D3, D5)

### Crypto design (offline recovery, no internet)

Per profile:

- **DEK** — random 256-bit key. Encrypts sensitive fields (AES-256-GCM): client names, notes, amounts. Structural fields (`taxYear`, `date`, ids) stay plaintext so lists/queries work.
- **Wrapping** — DEK is wrapped twice:
  - with a key derived from the **passcode** (PBKDF2-SHA256, 600k iters, per-profile salt),
  - with a key derived from the **recovery code** (same KDF, separate salt).
- **Verification** — `passcode_hash` (separate salt/context), constant-time compare.
- **Hint** — plaintext by design (D5); shown only on user request at the lock screen.
- **Recovery code** — 25 chars, 5 groups of 5, unambiguous alphabet (`7K2QW-9XM4T-B8NDR-P3V6H-C5Y9F`). Generated with `crypto.getRandomValues`, **displayed once** at setup. Either passcode or recovery code unwraps the DEK; recovery flow re-wraps against a new passcode.
- Losing both passcode and recovery code = profile data is cryptographically unrecoverable. Say so in the UI.

### Sessions

- Unlock: web sends passcode → API unwraps DEK → holds it **in memory**, keyed by a random session id. Web keeps the session id in memory only (never localStorage).
- **Lock** (manual or relaunch) / **Sign out**: session destroyed, DEK dropped. Relaunch always lands on `/lock` (or `/setup` when no profiles exist).

### As built (migration `0001_profiles_encrypted_records`, 2026-11-04)

- Every record table has `user_id` and a `payload` column: AES-256-GCM ciphertext of the sensitive fields (names, notes, amounts) bound to the table name. Plaintext: ids, `date`, `tax_year`, links.
- Receipt pages (JPEG) and export PDFs are encrypted on disk with the DEK. `GET /files/:name` and `GET /exports/:id/file` decrypt for the owning session only; links carry `?s=<session>` because `<img>`/`<a>` can't send headers.
- The recovery code is also stored encrypted with the DEK (`recovery_code_enc`) so Settings can reveal it after a passcode check; regenerating re-wraps the DEK and invalidates the old code.
- **401 = no unlocked session** (web goes to `/lock`). **403 = wrong passcode/recovery code**, body `{ attemptsLeft, retryAfterMs }`; 5 failures → 30s cooldown per profile, tracked in API memory.
- API listens on 127.0.0.1 with CORS limited to the web origin; migrations run on startup.
- **Legacy import:** the migration renames the pre-profile tables to `legacy_*`; the first profile created inherits those rows (re-encrypted), year settings become rent/life-assurance reliefs, then the legacy tables and plaintext files are removed.
- **Backup** (`.simpletax`): JSON envelope around one blob sealed with the DEK — all records, receipt pages, reliefs, tax reviews, display settings — plus the DEK wrapped by the passcode and recovery code as they were at backup time. The same profile opens it directly; any other profile (e.g. on a new machine) opens it with that old passcode or recovery code. Restore previews counts, needs the current profile's passcode, and puts the current data back if anything fails.
- Other tables: `reliefs`, `exports` (status generating/ready/failed, PDF made with pdfkit + bundled Noto Sans for ₦), `tax_reviews` (a profile's "I checked the bands" for a year).

### DB — `users` table (drizzle, migration)

```
users
  id                      text pk (uuid)
  name                    text not null          -- shown in picker
  business_name           text                   -- optional, shown in sidebar
  currency                text not null dflt 'NGN'
  passcode_salt           blob not null
  passcode_hash           blob not null
  dek_salt                blob not null          -- KDF salt for passcode wrap
  dek_wrapped_by_passcode blob not null
  recovery_salt           blob not null
  dek_wrapped_by_recovery blob not null
  recovery_code_enc       text not null          -- recovery code sealed with the DEK
  hint                    text
  auto_lock_minutes       integer dflt 10        -- 0 = never
  created_at / updated_at text
```

Sensitive tables (`income`, `expenses`, `employment`, …) gain `user_id` + encrypted payload columns for sensitive fields. `packages/core/money.ts` gains `formatMoney(kobo, currency)`.

### API surface (apps/api)

| Endpoint | Purpose |
|---|---|
| `GET /profiles` | Picker: id, name, businessName, currency, hasHint |
| `POST /profiles` | Create (name, business?, currency, passcode, hint?) → returns recovery code **once** |
| `POST /sessions` | Unlock with `{profileId, passcode}` → `{sessionId}` |
| `POST /sessions/recover` | `{profileId, recoveryCode, newPasscode}` → new session (passcode reset) |
| `POST /sessions/:id/lock` | Lock/logout — drop DEK |
| `GET /profiles/:id/hint` | Lock screen "Show hint" (public by design, D5) |
| `GET /session` · `PUT /profile` | Signed-in profile; name, business, currency, hint, auto-lock |
| `POST /profile/passcode` | Change passcode (requires current; other sessions are locked) |
| `POST /profile/recovery-code` · `/regenerate` | Reveal / replace the recovery code (requires passcode) |
| `POST /profile/reset` · `POST /profile/delete` | Erase records / delete profile (passcode; delete also needs the exact name) |
| `GET /backup` · `POST /backup/preview` · `POST /backup/restore` | Encrypted backup and restore |
| `/years/:y/reliefs`, `/reliefs/:id` | Relief CRUD |
| `PUT /years/:y/tax-review` | Mark a year's bands as reviewed |
| `/exports`, `/exports/:id/retry`, `/exports/:id/file` | Export history, generate, retry, download |

---

## 4 · Flow inventory

Status: ✅ on board · ◐ partial · ⬜ to design/build.

### Core loop
1. ✅ **First run** → F23 setup → empty Side income → record payout → list with one row.
2. ✅ **Record payout** — form designed (desktop); post-save return/feedback to spec (toast + row visible).
3. ✅ **Validation** — native required/format checks; every `FormDialog` shows a summary of the fields that failed ("Check 2 fields: Date received, Client.") and scrolls the first into view; API errors arrive as toasts.
4. ✅ **Edit payout** — same form prefilled, from row/card Edit.
5. ✅ **Delete payout** — AlertDialog confirm; entry from row overflow / edit form.
6. ✅ **Attach proof while recording** — dropzone designed; chosen/uploading/attached-list states to spec.
7. ✅ **Manage receipts later** — "2 receipts" → viewer → add/remove.
8. ✅ **Link job cost to payout** — *the* differentiator; decision: link from cost form (pick payout) v1.
9. ✅ **Standalone cost → link later.**
10. ✅ **Cross-year cost attribution** — inline explanation mechanism.
11. ✅ **Withholding tax + credit tracking** — "Deducted in YYYY" lifecycle.
12. ✅ **Resolve missing amount** — a payout, expense or payslip saved with a zero amount shows an "Add amount" chip in place of the figure; it opens the edit dialog with the amount focused and selected.

### Other sections
13. ✅ **Expenses CRUD** (mirrors payouts; cross-source, filter by source). 14. ✅ **Income sources** (§9 — replaces Side income + Salary). 15. ✅ **Reliefs**. 16. ✅ **Overview** (BY INCOME SOURCE, drill-down, currency-aware).

### Report
17. ✅ **Exports page** — **Export report modal** (scope: current year / selected / all years, **income sources** (all, or pick some), include-receipts switch, PDF note), generating state with **Cancel**, printable PDF layout, and **exports history**: every export tracked with date, scope (and sources), years, format, size and status (Ready / Generating / Failed) with re-download and retry. A partial (some-sources) report lists only those sources' records, their net and allocated tax, and states the full-year total it comes from.

### Access & system
18. ✅ **Year switch** — desktop Select, mobile sheet; empty-year state.
19. ◐ **Load failure → retry.** 20. ✅ **Saving + post-save feedback** (Sonner toast convention).
21. ✅ **Mobile nav sheet.** 22. ✅ **Responsive form + table views (tablet 834 / mobile 390).**
23. ✅ **F23 Setup wizard** — steps: ① Profile (name, business?, **currency**) → ② Passcode → ③ Confirm → ④ Recovery (hint, code, copy, "saved it" checkbox) → done → app. Skippable nothing; back always available.
24. ✅ **F24 Unlock** — profile picker (cards w/ avatar initials, name, currency) → passcode pad → in. Wrong-PIN inline error; 5 attempts → 30s cooldown. "Show hint" reveals plaintext hint. "Use another profile" returns to picker.
25. ✅ **F25 Recovery** — "Forgot passcode?" → recovery code entry → set new passcode (+ optional new hint) → DEK re-wrapped → session starts.
26. ✅ **F26 Change passcode** — Settings; requires current passcode; re-wraps DEK; optional new hint.
27. ✅ **F27 Lock** — sidebar/Sheet "Lock now"; **relaunch always locked** (D4).
28. ✅ **F28 Sign out / Switch profile** — sign out ends the session → profile picker. **Switch profile** (sidebar identity / rail avatar) opens a dialog listing every profile (avatar, name, business · currency; current tagged, others "Passcode") plus "Add a profile"; picking one locks this profile and opens that profile's passcode screen (`/lock?profile=`). The lock screen's picker uses the same rows (`ProfileRow`).

---

## 5 · Screen inventory (routes)

| Route | Desktop 1280 | Tablet 834 / Mobile 390 | States |
|---|---|---|---|
| `/setup` | Wizard card on wash, step indicator | same, 44px targets | each step + invalid |
| `/lock` | Profile picker ↔ passcode pad | same | error, cooldown, hint shown, recovery entry |
| `/` Overview | summary band, BY SOURCE, TAX SNAPSHOT, bands | stacked cards | first use, estimate unavailable, unverified warning |
| `/income` | Income sources: summary band, "One tax, shared." note, SOURCE · TYPE · GROSS · COSTS · NET · SHARE OF TAX | rail (no type/gross) / source cards | no sources yet |
| `/sources/$id` | header (name, type, actions: year · Edit source · Record payout / Add payslip · … archive/delete) · summary band · Payouts or Payslips (search, filters, table) · Expenses | same, stacked | empty year, archived |
| `/income/$id`, `/salary/$id` | payout / payslip details, back to its source | stacked + action bar | — |
| `/salary` | redirects to `/income` | | |
| `/expenses`, `/expenses/$id` | same pattern, "Deducted in YYYY" chip, source on each row, filter by source | same | same |
| `/reliefs` | TOTAL RELIEFS band, TYPE·DETAIL·AMOUNT table | stacked | empty |
| `/exports` | history table (DATE · SCOPE with size subline · YEARS · FORMAT · STATUS · ACTION); **Export report opens a modal** | full-width trigger button + stacked history cards (size in scope line) | generating · ready · failed · retry |
| `/settings` | Profile · Security · Backup & restore · Tax · Reset-or-remove cards | single column | every action in a dialog |

---

## 6 · Component inventory

### shadcn primitives (installed, themed once via tokens)

Button (variants × sizes 40/44) · Input · Label · Form (label/control/caption anatomy) · Select · InputOTP (passcode) · Checkbox · RadioGroup (export scope) · Switch (auto-lock) · Badge (metadata chips: neutral / action-tint / danger-tint) · Alert (info / warning / destructive) · AlertDialog (delete, reset, wipe) · Dialog · Sheet (mobile nav + forms) · **Sidebar** (D1) · Card · Table · Skeleton · Separator · Breadcrumb · Tooltip · Sonner (post-save/export feedback) · Avatar (profile initials) · Calendar + Popover (date pick) · Pagination · Command (search, later)

### Custom SimpleTax components (built in `apps/web/src/components/`)

| Component | File | Notes |
|---|---|---|
| `AppShell` | `app-shell.tsx` | 240px sidebar ≥1024 · 64px icon rail 768–1023 · 56px header + 296px Sheet <768; identity footer (sign out); inactivity auto-lock |
| `Logo` / `LogoMark` | `logo.tsx` | 28px ink tile + `SimpleTax.`; auth screens place it above the card |
| `PageHeader` | `page-header.tsx` | Inter title · description · actions (year select + primary); actions row drops below on mobile |
| `YearSelect` | `kit.tsx` | sets `?year=`; year is session-wide |
| `SummaryBand` / `Figure` | `kit.tsx` | wash band with rules; two-tier figures; on mobile the lead metric sits above a split row |
| `BorderedTable` · `TableSection` · `TableHead` · `TableRow` · `MobileRow` | `kit.tsx` | one section per breakpoint so first/last-row rules hold; grid templates keep head and rows aligned |
| `RowAction` · `ActionsMenu` | `kit.tsx` | inline Edit/Delete; anchored dropdown for "More"/"…" (D17) |
| `FormDialog` · `DialogActions` · `ConfirmDelete` | `kit.tsx` | 420px dialog, focus to first field; Delete left / Cancel + primary right; destructive confirm (D16) |
| `FormField` · `SelectField` · `SearchField` · `Pagination` | `kit.tsx` | 40/44px controls; `* ` required, `· Optional` |
| `EmptyState` · `Footnote` · `WarningBanner` | `kit.tsx` | board "Empty · Contextual guidance"; wash strip with bold lead; warning strip |
| `PendingFiles` · `ReceiptsDialog` · `ReceiptPreview` | `receipts.tsx` | dropzone + uploaded list; manage/remove; paged in-app preview with "can't preview" state |
| `PayoutDialog` · `ExpenseDialog` · `PayslipDialog` | `*-dialog.tsx` | record/edit forms; payslip duplicate-period review |
| `DetailCard` · `Breakdown` · `InfoList` · `BackLink` · `MobileActionBar` | `detail.tsx` | record details pages |
| `AuthLayout` · `PasscodePad` · `RevealToggle` | `auth-layout.tsx`, `passcode-pad.tsx` | wash + logo + 400/480 card; six masked boxes |

---

## 7 · Build order (all steps done 2026-11-04; branch `feat/design-alignment`)

1. **This doc** ✅ → review.
2. **Board:** sidenav swap on desktop screen · Access panel (setup steps, unlock) · component sheet · mobile sheet state.
3. **Foundation:** tokens in `styles.css` (@theme), shadcn init + primitives, icon pipeline (`@iconify/react` + `@iconify-json/lucide`), retire emerald styles.
4. **Access vertical slice:** db migration (`users`, encryption cols) → API endpoints → `/setup`, `/lock`, session guard → sidebar shell.
5. **Side income** end-to-end (list, record, edit, receipts) → expenses → salary → reliefs → overview → report.

---

## 8 · Screen production checklist (standing instruction)

Design only — no code. One screen at a time; verify alignment, readability, overflow and touch targets before moving on. Every distinct primary screen gets its own Desktop 1280 / Tablet 834 / Mobile 390 layouts; screens are never swapped for differences-only specimens. Sign-in (Lock) and sign-up (Setup) get complete responsive layouts even where they share components.

Interactions are not duplicated: one shared interaction section per screen family; modals/dialogs/drawers/menus shown once at a representative size; only variable content redrawn when containers are shared; responsive interaction variants only where structure materially changes (e.g. desktop dialog vs mobile full-screen task). State coverage (hover/focus/disabled/validation/loading) lives in the design system, not in screen redraws. Every specimen carries annotations: trigger · outcome · dismissal · navigation · permissions · recovery.

**Order:** Overview → Expenses → Salary → Reliefs → Settings → Lock → Setup. Interaction specimens attach to their family as encountered.

**Board organization (corrected convention):** every screen is a real, full application screen — no grouped specimen cards. Flows become screen sequences (Setup = 3 step screens ×3 viewports; Lock = select profile → passcode → recovery ×3). Interaction specimens are a **copy of the real screen with the overlay on top** — scrim covering the screen, dialog/drawer rendered over it — placed beside their screen family, with trigger/outcome/dismissal annotations on the scrim. Never an abstract card.

**Card & auth rules (added):** card footer actions (primary CTA / action rows) always get 10px extra space above them — forms never crowd their buttons. Auth screens center everything: the Logo lockup is centered above the card on every viewport, and identity blocks (avatar · name · prompt) are center-aligned. Back buttons carry a `chevron-left` icon before the label.

**Setup wizard v2 (chosen option C):** one question per step — ① Profile ② Passcode ③ Confirm ④ Recovery (hint + recovery code + saved-it gate live together on ④). Auth cards are 480px wide (full-width mobile), centered grammar: centered Inter title/caption, centered mono-caps pad labels with centered OTP pads, left-labeled free-text fields, 10px footer spacer. **Step indicators:** numbers + labels on desktop/tablet; **numbers only on mobile**. Board rows are ordered by user flow: SPEC → 01 Setup → 02 Lock → 03 Overview → 04 Side income → 05 Exports.

**Screens complete (board rows 06–09):** Expenses (summary band TOTAL/LINKED/UNLINKED, DataTable DATE·DESCRIPTION·LINKED-TO·AMOUNT·ACTIONS with cross-year chip, edit + destructive delete per row; mobile stacked with top-rule framing). Salary (GROSS PAY/PAYE WITHHELD/NET PAY band, payslip table PERIOD·EMPLOYER·GROSS·PAYE·NET; "PAYE is credit" footnote). Reliefs (single-metric TOTAL RELIEFS CLAIMED band, TYPE·DETAIL·AMOUNT table). Settings (section cards — PROFILE / SECURITY / DATA / TAX — ledger rows with label·value·action; destructive Reset row; verified-bands switch).

**Interaction specimens (rows 04/06/07/08 + Overview mobile):** every add-action opens its own dialog as an overlay copy of the real screen — Record payout (fields + proof dropzone), Record expense (incl. Linked-to-payout + Deducted-in-year selects), Add payslip (period/employer/gross/PAYE), Add relief (type/detail/amount/year). All share the anatomy: 420px dialog, 36px fields, Cancel/Save actions, scrim annotations (trigger · outcome · dismissal). **Mobile nav Sheet:** 296px left drawer over scrim — Logo + close, MENU items at 44px, identity footer w/ sign-out; dismiss via X, scrim tap, or nav tap.

**Bordered containers rule:** inside a bordered container (Settings section cards), rows are separated by hairlines and the **last row carries no bottom border** — the container closes the table. (Adopting fully-bordered tables across all screens: pending review.)

**Design-complete conventions (closing gaps):**
- **Edit dialogs** = the family's add-dialog, prefilled, with the title swapped to "Edit …" — no separate specimens.
- **Mobile dialogs** = same dialogs at full-width sheet scale (no structural change; waived from responsive redraw).
- **Empty-year / empty-screen states** = the library EmptyState placed under the page header; no per-screen redraws.
- **Delete confirm** (demonstrated on Expenses): AlertDialog over scrim — destructive fill, body names the record and its unlinks, recovery via 5s undo toast.
- **Receipts viewer** (Side income): dialog with receipt rows (view / remove), add-receipt row; opened by the receipts chip.
- **Settings security dialogs**: Change passcode (current field + new/confirm centered pads); Recovery code (warning strip, code box + copy, regenerate invalidates).
- **Year switcher**: popover menu under the select — years list with check on current, "All years" below a divider.
- **Export report — PDF artifact**: A4 portrait, ink-on-paper (no wash; only the net figure uses cobalt), Logo + report meta header, summary figures, mono-caps section tables for all record types, tax snapshot ledger, footer with generation note + page number.

**Board is design-complete:** all 9 screen families × 3 viewports, auth flows (4-step setup, 3-screen lock), 10 interaction specimens (5 add/export dialogs, receipts viewer, delete confirm, 2 security dialogs, nav sheet, year menu) + the print artifact. Implementation may begin on sign-off.

**Attachments rule:** every record type carries its own uploads — image or PDF only. Record payout (proof), Record expense (receipt), Add payslip (payslip). Same FileDropzone pattern with per-type captions; the receipts chip + viewer interaction (demonstrated on Side income) is shared across all attached records.

**Update — specimens & rules (latest pass):**
- **Bordered tables adopted everywhere** (all record tables, all viewports): 1px rule container, radius 8, 16px side padding; head row separated by rule with extra space before the first data row; **last row carries no bottom border** — the container closes the table.
- **Upload state** (demonstrated in Record payout): uploaded files list as rows — type icon, name, size · type, cobalt check for uploaded, Remove danger link — with a compact "Add another file" row beneath. Applies to expense receipt + payslip dropzones.
- **Edit modal** (demonstrated: Edit payout): the family dialog prefilled, title "Edit …", record subtitle in the header, actions = Delete (danger, left) · Cancel · Save changes. Edit expense/payslip/relief follow the same anatomy.
- **Change passcode**: two bordered sections — CURRENT PASSCODE (pad) in one, NEW + CONFIRM pads in the other.
- **Add relief**: optional "Linked to expense" select.
- Mobile Settings rebuilt (stacked rows: label + action, value beneath); mobile Reliefs rebuilt (compact summary strip: mono label left, two-tier figure right).
- Icon set + `image`.

**Income Profiles model — reopened 2026-11-04 as "income sources"; see §9.**

**Table v2 + layout rules (latest):**
- **Bordered table v2 (everywhere incl. modal copies + mobile lists):** container = 1px rule, radius 8, **padding 8px top/bottom only**; **16px horizontal padding lives in the head row and data rows themselves**; head separated by rule with extra space before first data row; **last row never has a bottom stroke** — the container closes the table. Mobile stacked lists use the same container (replacing the old top-rule framing).
- **Titles/subtitles stack vertically** — a title never shares a line with its description/subtitle (dialog headers included).
- **Auth screens top-aligned:** the Logo + card sit at the top of the screen (72px desktop/tablet, 40px mobile), not vertically centered.
- **UploadedFiles component** added to the library (file rows: type icon · name · size/type · cobalt uploaded check · Remove; "Add another file" row).

**Corrections & additions:**
- Row horizontal padding (16px) verified on ALL 27 bordered tables (92 rows incl. mobile lists and modal copies); last row of every table carries no bottom stroke — the container border replaces it.
- Scrim annotations (white mono spec titles) sit at the TOP of every overlay specimen, never the bottom.
- Recover profile card leads with the profile identity (avatar · name · business · currency) — multi-profile safety so users always see whose profile they're recovering.

**Table v2 — verified complete (root cause found):** earlier "last row unstroked" passes used `stroke: undefined`, which is a no-op in pen Updates — strokes were never cleared. Fixed properly with an explicitly disabled stroke (`{enabled:false}` + strokeWidth 0). Verified zero offenders across ALL table containers (Bordered Tables, Settings sections, Tax Snapshots) in a fresh audit: container padding [8,0] everywhere, rows [10,16]+, section labels in their own padded row, last row never stroked. Board-verified reference: Settings tablet · Section PROFILE.

**Table rule — final, verified on all 52 tables (every screen, every viewport, modal copies included):** container = 1px rule, radius 8, padding [8,0]; rows carry 16px side padding; **first row has a border TOP on desktop/tablet only — mobile first rows have no top border**; middle rows bottom-only; **last row never has a bottom stroke** (explicitly disabled stroke — `undefined` is a no-op). In headed tables the Table Head's own bottom border is removed — the first data row's top border is the single separator. Scrim annotation titles: deleted from overlays (spec info lives in this doc).

**Refinements:** Edit actions (icon + label) always in `action` primary. Mobile Settings panel grows to fit content (no fixed height). Mobile payslip cards stack one fact per line (period+edit / employer / gross / PAYE / net right-aligned cobalt). Recover-profile identity = avatar + name only. In-screen annotation strips removed entirely — interaction notes live in this doc, never on screens.

**Table actions rule (system-wide, normalized):** every record row carries **Edit + Delete**. Desktop + tablet: **icon + text together** for both (Edit = pen-line + "Edit" in `action`; Delete = trash-2 + "Delete" in `danger`). Mobile: **icons only** (edit + delete glyphs, no labels). Exports rows keep Download/Retry as their actions (icon+text on desktop/tablet, icon-only on mobile). 50 rows normalized across all screens and modal copies.

**Table spacing rule (from overflow fixes):** table rows and head rows use a **12px column gap** on desktop/tablet — fixed-width cells (dates, amounts, actions) never touch; the client/description cell takes `fill_container` between them. Action column widths: desktop 140px (230px where a receipts chip shares the cell), tablet 130px right-aligned. Mobile rows are stacked (no column pressure). Verified by render on all screens + modal copies.

**Header/row alignment rule:** table header cells must mirror the row cell widths exactly (including the ACTIONS column — 140/230 desktop, 130 tablet); headers and rows share the same 12px gap and 16px inset. After any column-width change, sync header widths to the measured row widths — never leave them hardcoded. (This pass: 11 header cells synced across all headed tables incl. modal copies.)

**Delete confirmations — complete:** every table with a Delete action now has a confirmation overlay specimen beside its screen: Side income (payout — notes receipts removal + cost unlinking), Expenses (expense — notes unlinking), Salary (payslip — notes year figures update), Reliefs (relief — notes totals update). Shared anatomy: scrim over the real screen, 400px dialog, destructive title naming the record, consequence body, Cancel + danger Delete. All deletes recover via 5s undo toast.

**Mobile card actions rule:** on every mobile list card, actions (edit/delete, download/retry) sit at the **TOP-RIGHT of the first row** — never the bottom. Meta (status chips, scope lines) moves to the lines below. Applied: Side income, Salary, Reliefs, Expenses, Exports — all consistent.

**Component Library = single source of truth (complete).** New sections added so every pattern on the board has one spec home:
- **§ Table (top of Col A)** — the one table design, three specimens: **Record table** (desktop/tablet: bordered container [8,0], rows 16px inset, 12px gaps, first-row top border, last row never bordered, header = row widths, Edit+Delete icon+text), **Ledger** (settings/snapshot: label row + label/value/action rows, mobile stacks value under label), **Mobile card list** (actions top-right always, no first-row top border, one fact per line).
- **§ SummaryBand** — wash band specimen (mono-caps label / two-tier figure / caption, payoff in action).
- **§ Dialog anatomy** — the one modal template: stacked title/subtitle, content, 10px footer spacer, footer = left destructive (optional) + Cancel/Save; scrim + width rules.
- **§ Overlays** — mobile nav sheet specimen (brand + close, nav items, identity footer) + year menu popover (check on current, "All years" below divider).
- **§ Footnote strip** — bold lead + explanation on wash.
- **§ Wizard steps** updated to 4 steps + mobile numbers-only variant.
Existing sections already cover: buttons, badges, avatars, tooltip, toast, inputs (incl. MoneyInput/DateField), selection controls (incl. PasscodePad), cards, SummaryCard, MetricStat, breadcrumb, pagination, skeletons, alerts, confirm dialog, calendar, wizard steps, ProfileCard, RecoveryCode, FileDropzone + **UploadedFiles**, IdentityBlock, PageHeader, Logo/LogoMark.

**Latest refinements:**
- **Exports mobile (exception):** status chip stays TOP-RIGHT of the first row; the Download/Retry action moves to the BOTTOM — with icon + text label (the one mobile table where labels return). All other mobile tables remain icons-only top-right.
- **Reset profile confirm:** destructive overlay on Settings — danger warning strip spelling out full erasure, ENTER PASSCODE TO CONFIRM pad (action disabled until 6 digits match), Cancel + danger "Erase everything".
- **Salary employer cell:** employer name (13/500) with employment type beneath in muted secondary (12) — stacked in every table cell and mobile card, matching the client/description pattern.

**Edit modals — complete for every family:** Edit payout (Side income), Edit expense (Expenses), Edit payslip (Salary — incl. Employment type select), Edit relief (Reliefs — incl. linked-to-expense). All share the anatomy: prefilled family fields, stacked title + record subtitle, footer = Delete (danger, opens confirm) · Cancel · Save changes. Every record table's Edit action now resolves to a designed screen.

**Inline creation (Add relief):** when linking a relief to an expense that doesn't exist yet, the modal offers **“＋ Create new expense”** beneath the link select — expanding an embedded bordered section inside the same dialog: Description · Amount · Date · Deducted-in-year · **Receipt dropzone** (image/PDF). The new expense saves together with the relief and links automatically. Pattern reusable wherever a link target may not exist yet.

**Library layout (canonical): 8 columns** — A Actions & status · B Inputs · C Selection controls · D Data display · E Feedback & overlays · F SimpleTax components · **G Tables** (the § Table section as its own column) · **H Patterns & flows** (UploadedFiles · SummaryBand · Dialog anatomy · Overlays · Footnote). Never merge G/H back into A/F.

**Rollback recovery:** file was reverted past several changes; all rebuilt and cross-call verified — salary employer/type stacking, exports mobile (chip top-right, labeled action bottom), Edit expense/payslip/relief overlays, inline-expense creation in Add relief.

---

## 9 · Income sources (v0.4 — agreed 2026-11-04, board row 10, built 2026-11-05)

An **income source** is one stream of income the person has: a job, or a freelance business /
side hustle. Every income record and every expense belongs to exactly one source. ("Profile" stays
reserved for the person who unlocks the app.)

### Model

| Entity | Belongs to | Fields |
|---|---|---|
| **Income source** | profile | name, type **salaried** \| **freelance**, employer (salaried) or business name (freelance), employment type (salaried), notes, archived |
| **Payslip** | salaried source | period, gross, PAYE, pension, NHF, NHIS, notes, files — employer comes from the source |
| **Payout** | freelance source | date, client, description, gross, WHT, files |
| **Expense** | any source (required) | date, description, paid to, amount, category, files; optional link to one payout of the same source |
| **Relief** | profile (unchanged) | reliefs are personal, not per source |

Expenses can sit on salaried sources, but they are **tracked, not deducted** — employees generally
can't deduct work costs. They show in that source's net with a "Not deductible" chip and never
enter the tax computation. Freelance expenses are deductible against their own source.

### Tax rules

1. **One computation.** Taxable income = salary gross (all salaried sources) + each freelance source's
   profit − reliefs, run through one set of bands. Never tax sources separately and add the results:
   each would restart at the 0% band and understate the tax.
2. **Losses don't cross sources.** A freelance source's profit = its gross − its deductible expenses,
   **floored at zero per source**. One hustle's loss offsets neither salary nor another hustle.
   (Carrying a loss forward against the same business's later profit: later; confirm the rule with a
   tax adviser before building it.)
3. **Allocated tax per source.** For display and exports, total tax is split across sources in
   proportion to each source's contribution to taxable income, labelled "share of total tax".
   Withholding credits stay with their source (PAYE → salaried, WHT → freelance), so each source shows
   share of tax − its own credits = its share of the balance.
4. Expenses linked across tax years keep today's rule: deducted in the year paid, still counted
   against their job.

### Screens (to design on the board first — D12)

- **Nav:** Side income + Salary merge into **Income**. Expenses stays (cross-source, filter by
  source). Reliefs, Exports, Settings unchanged.
- **Income (list of sources):** summary band (total gross · total costs · net) and one card/row per
  source: name, type chip, year gross, costs, net, share of tax. "Add income source".
- **Income source page:** header (name, type, employer/business) + actions (Edit source, Archive);
  summary band; tabs or sections: **Payslips** (salaried) or **Payouts** (freelance), and **Expenses**.
  Record and edit dialogs are today's, with the source preset.
- **Add / edit source dialog:** type (salaried / freelance), name, employer or business name,
  employment type (salaried), notes.
- **Overview:** BY SOURCE lists real sources (name, gross, costs, net, share of tax).
- **Expense dialog:** "Income source" select (required) above "Linked payout" (filtered to that source).
- **Export dialog:** scope gains **Sources** (all, or pick some). A partial export lists only those
  sources' records, their net and allocated tax, and always states the full-year total it comes from:
  "Allocated share of ₦X total estimated tax, computed on all income for YYYY."

### Migration from today's data

- Each distinct employer on payslips → a salaried source (employment type from the payslips).
- All payouts → one freelance source "Side income" the user can rename or split later
  (move payouts between sources from the payout's actions).
- Expenses linked to a payout → that payout's source. Unlinked expenses → "Side income".
- Records stay encrypted; sources get their own encrypted payload (name, employer/business, notes).

### API (sketch)

`GET/POST /sources`, `PUT/DELETE /sources/:id` (delete only when empty; otherwise archive);
`source_id` required on payslips, payouts and expenses; summary gains `sources[]` with gross, costs,
net, credits and allocated tax; `POST /exports` gains `sourceIds?`.

### As built (migration `0002_income_sources`, 2026-11-05)

- **Tables:** `income_sources` (type, archived, encrypted payload: name, employer, business name,
  employment type, notes); `source_id` on `employment`, `income`, `expenses`; `source_ids` on `exports`.
- **Migration of existing rows** runs at unlock (`RecordsService.ensureSources`) because the employer
  names that decide the grouping are encrypted. It follows the rules above. Restoring a version 1
  backup and the pre-profiles import use the same rules (`sourcePicker`). Backups are version 2 and
  carry sources.
- **Payslips** take employer and employment type from their source; renaming a job renames its payslips.
- **Moving** a payout to another freelance source (Edit payout → Income source) moves its linked expenses too.
- **Delete** only works on a source with no records in any year (409 otherwise); **Archive** hides it
  from the record forms and the export picker; archived sources still show in years they have records.
- **Tax:** `computeTax` takes `freelance[]` (gross + deductible per source) and floors each profit at
  zero; `allocate()` splits the tax by contribution in whole kobo (largest remainder) so shares add up
  exactly. `scripts/check-tax.ts` and `scripts/check-api.mts` cover both rules.
- **Deducted-in year** stays derived from the payment date (decided 2026-11-05); the board shows it as
  a read-only line, not a select.

### Open

- Loss carry-forward against the same business's later profit (confirm the rule first).
