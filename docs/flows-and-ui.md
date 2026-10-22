# SimpleTax — Flows & UI Inventory (v0.2)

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

- Type: **Inter** (primary) — 11 caption / 12 secondary / 13 body + labels / 14 intro / 28 metric-lg (mobile) / 36 metric / 40 display; page titles 24 desktop · 20 tablet/mobile; weights 400–700; figures tabular. **IBM Plex Mono** (secondary) — **page titles** (600, tracking −0.2) and ALL-CAPS micro-labels: metric headings, breadcrumb/eyebrow lines (`RECORDS / 2026`), table column heads (10–11px, 500, tracking 1.1–1.2).
- Amounts: **two-tier figures** — digits large (36 desktop · 17 tablet · 28 mobile summary; mini figures 13–15), ₦ symbol and kobo suffix at ≈45% of digit size in `secondary`, baseline-aligned. Tabular numerals, right-aligned in tables. Currency symbol from profile (D6).
- **Compact rhythm (system-wide):** page padding 24/32 desktop · 20/24 tablet · 16 mobile; section gap 20/16/14; table rows 10px (desktop) / 8px (tablet) vertical padding, 13px body / 12px secondary; cards 14–16px padding; nav rows 32px. Dense like an accounting tool — spacing is structure, not air.
- **Header unit:** eyebrow + title + description form ONE tight group (6px internal gaps, 4px on mobile) separated from the page body by a larger break — 28px desktop · 24px tablet · 18–20px mobile. Intra-group space is always smaller than inter-section space. The description stays on every viewport, including tablet and mobile.
- **Table framing:** the last row always carries a bottom rule (tables close); mobile stacked lists open with a top rule on the first item (lists are framed even without a header row).
- Amounts: **tabular numerals, right-aligned** in tables/metrics. Currency symbol from profile (D6).
- Space: 4 base scale (4/8/12/16/24/32). Control radius **6px**, cards **8px**, swatches 8px.
- Controls: **36px** desktop height (compact tool density), **44px** on touch/mobile. Nav rows: **32px**, 16px icons, 13px/500 labels, 2px gaps. Focus: 1.5px cobalt ring + 3px `#2454DB30` halo.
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
│ SYSTEM         │  mono caps group label
│ ⚙ Settings     │  profile · passcode · reset
│ ───────────────│
│ (AO) Name      │  identity block: 36px avatar (ink, initials),
│      Personal  │  sub = business name or "Personal"
│        ⇥ Sign out │ standard log-out icon
└────────────────┘
```

- Surface: sidebar `wash`, content `paper` — depth without shadows.
- Compact engineering-tool density (Vercel-informed, not copied): 32px nav rows, 16px icons, 13px/500 labels, tight 2px rhythm, `MENU` caps label. **Settings lives in MENU after Exports** — no bottom group. Identity block stays as the footer.

- Content header pattern per page: Plex Mono title · Inter description · actions right (year Select + primary). No breadcrumbs.
- Collapsible sidebar: v-next; fixed 240 for now.
- Sign out / change passcode / reset live in **Settings** + identity menu.

### Mobile web (390) — header + Sheet

- Website header (56px, bottom rule): `☰ Menu` · `SimpleTax.` **only** — no filters in the header. **No status bar, no native app chrome** (D11).
- **Control row:** the year filter lives in the page body, directly below the header unit, beside the primary CTA — `[ year select | CTA fills remaining width ]`, both 44px. Pages without a CTA (Overview) show the select alone. Desktop/tablet keep the year select in the header actions next to the CTA.
- Sheet slides in with the same section list (44px rows), identity block, Lock now, Sign out at bottom.
- The locked screens (`/setup`, `/lock`) sit **outside** the shell, full-screen `wash`.

### Global state

- **Year** is a cross-cutting lens: every list defaults to the selected year; stored per session, not per profile.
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
  hint                    text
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
| `POST /profiles/:id/passcode` | Change passcode/hint (requires current passcode) |

---

## 4 · Flow inventory

Status: ✅ on board · ◐ partial · ⬜ to design/build.

### Core loop
1. ◐ **First run** → F23 setup → empty Side income → record payout → list with one row.
2. ✅→⬜ **Record payout** — form designed (desktop); post-save return/feedback to spec (toast + row visible).
3. ✅→⬜ **Validation** — error input/caption designed; full-form invalid pattern (summary + scroll-to-first).
4. ⬜ **Edit payout** — same form prefilled, from row/card Edit.
5. ⬜ **Delete payout** — AlertDialog confirm; entry from row overflow / edit form.
6. ◐ **Attach proof while recording** — dropzone designed; chosen/uploading/attached-list states to spec.
7. ⬜ **Manage receipts later** — "2 receipts" → viewer → add/remove.
8. ⬜ **Link job cost to payout** — *the* differentiator; decision: link from cost form (pick payout) v1.
9. ⬜ **Standalone cost → link later.**
10. ⬜ **Cross-year cost attribution** — inline explanation mechanism.
11. ◐ **Withholding tax + credit tracking** — "Deducted in YYYY" lifecycle.
12. ⬜ **Resolve missing amount** — chip → edit with field focused.

### Other sections
13. ⬜ **Expenses CRUD** (mirrors payouts). 14. ⬜ **Salary** (employer, payslips, PAYE). 15. ⬜ **Reliefs**. 16. ⬜ **Overview** (combined picture, drill-down, currency-aware).

### Report
17. ◐ **Exports page** — **Export report modal** (scope: current year / all years, include-receipts switch, PDF note), generating state, printable PDF layout, and **exports history**: every export tracked with date, scope, years, format, size and status (Ready / Generating / Failed) with re-download and retry.

### Access & system
18. ⬜ **Year switch** — desktop Select, mobile sheet; empty-year state.
19. ◐ **Load failure → retry.** 20. ✅→⬜ **Saving + post-save feedback** (Sonner toast convention).
21. ⬜ **Mobile nav sheet.** 22. ⬜ **Responsive form + table views (tablet 834 / mobile 390).**
23. ⬜ **F23 Setup wizard** — steps: ① Profile (name, business?, **currency**) → ② Passcode (create + confirm + optional hint) → ③ Recovery code (reveal once, copy, "saved it" checkbox) → done → app. Skippable nothing; back always available.
24. ⬜ **F24 Unlock** — profile picker (cards w/ avatar initials, name, currency) → passcode pad → in. Wrong-PIN inline error; 5 attempts → 30s cooldown. "Show hint" reveals plaintext hint. "Use another profile" returns to picker.
25. ⬜ **F25 Recovery** — "Forgot passcode?" → recovery code entry → set new passcode (+ optional new hint) → DEK re-wrapped → session starts.
26. ⬜ **F26 Change passcode** — Settings; requires current passcode; re-wraps DEK; optional new hint.
27. ⬜ **F27 Lock** — sidebar/Sheet "Lock now"; **relaunch always locked** (D4).
28. ⬜ **F28 Sign out / Switch profile** — session ends → profile picker.

---

## 5 · Screen inventory (routes)

| Route | Desktop 1280 | Tablet 834 / Mobile 390 | States |
|---|---|---|---|
| `/setup` | Wizard card on wash, step indicator | same, 44px targets | each step + invalid |
| `/lock` | Profile picker ↔ passcode pad | same | error, cooldown, hint shown, recovery entry |
| `/` Overview | sidenav shell, metric hero | stacked cards | empty (no profiles data) |
| `/income` | metrics + table | stacked records | empty, loading, error, year-empty |
| `/expenses` | comparison table | stacked | same |
| `/salary` | table | stacked | same |
| `/reliefs` | list | stacked | empty |
| `/exports` | history table (DATE · SCOPE with size subline · YEARS · FORMAT · STATUS · ACTION); **Export report opens a modal** | full-width trigger button + stacked history cards (size in scope line) | generating · ready · failed · retry |
| `/report` | print-ready summary | view-only | generating, done |
| `/settings` | sections: profile, security (passcode, hint, reset) | same | confirm dialogs |

---

## 6 · Component inventory

### shadcn primitives (installed, themed once via tokens)

Button (variants × sizes 40/44) · Input · Label · Form (label/control/caption anatomy) · Select · InputOTP (passcode) · Checkbox · RadioGroup (export scope) · Switch (auto-lock) · Badge (metadata chips: neutral / action-tint / danger-tint) · Alert (info / warning / destructive) · AlertDialog (delete, reset, wipe) · Dialog · Sheet (mobile nav + forms) · **Sidebar** (D1) · Card · Table · Skeleton · Separator · Breadcrumb · Tooltip · Sonner (post-save/export feedback) · Avatar (profile initials) · Calendar + Popover (date pick) · Pagination · Command (search, later)

### Custom SimpleTax components (built in `apps/web/src/components/`)

| Component | Anatomy / notes |
|---|---|
| `AppShell` | Sidebar + content + year context; guards session |
| `PageHeader` | **Plex Mono title** · Inter description · actions — **no breadcrumbs** on nav-based screens |
| `Logo` / `Logo Mark` | reusable components (library): 28px ink lettermark tile + `SimpleTax.` wordmark / tile only. Every instance is a ref — edit the component once, updates everywhere. Auth screens place the Logo **above** the card on the wash, never inside it. |
| `MetricStat` | mono-caps label / two-tier figure (36 desktop · 17 tablet · 28 mobile) / caption; the payoff metric (net) emphasized in `action` |
| `SummaryBand` | wash band (radius 8, 18×24 pad) holding the page's MetricStats; hairline separators stretch full height; desktop + tablet |
| `SummaryCard` | wash card (mobile, 16px pad · 12px gap), 3-section grid: head group (mono-caps label + big two-tier figure, 6px) → horizontal hairline → two-column split, **no vertical divider — the standout figure (net) sits alone at the bottom-right in `action`**. Only for 3-figure cards; 1–2 figure cards (Expenses, Reliefs) exempt |
| `PayoutTable` / `PayoutCard` | compact desktop rows (10px pad, 13px body / 12px secondary) / mobile stacks; mono-caps column heads (RECEIVED · CLIENT / PROJECT · GROSS · JOB COSTS · NET KEPT · ACTIONS) |
| `EmptyState` | title · body · primary action ("No payouts yet") |
| `ErrorState` | title · body · Retry ("Couldn't load records") |
| `FootnoteNote` | wash strip, bold lead + explanation ("Gross ≠ net.") |
| `MoneyInput` | ₦-symbol prefix from profile currency, tabular, >0 rule |
| `DateField` | `dd / mm / yyyy` segmented |
| `YearSelect` | Select bound to year context |
| `FileDropzone` | idle / uploading / attached list (receipts) |
| `ExportDialog` | modal on 40% ink scrim: scope radios + include-receipts switch + Cancel / Export actions; opened by any Export report button |
| `ProfileCard` | picker card: avatar initials, name, business, currency |
| `PasscodePad` | InputOTP 6, dot masking, error/cooldown states |
| `RecoveryCodeDisplay` | mono 5×5 code, copy button, "saved it" checkbox |
| `CurrencySelect` | flag-less select: symbol + name + code |
| `IdentityBlock` | sidebar footer: avatar, name, Lock now |

---

## 7 · Build order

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

**Setup wizard v2 (chosen option C):** one question per step — ① Profile ② Passcode ③ Confirm ④ Recovery (hint + recovery code + saved-it gate live together on ④). Auth cards are 480px wide (full-width mobile), centered grammar: centered Plex Mono title/caption, centered mono-caps pad labels with centered OTP pads, left-labeled free-text fields, 10px footer spacer. **Step indicators:** numbers + labels on desktop/tablet; **numbers only on mobile**. Board rows are ordered by user flow: SPEC → 01 Setup → 02 Lock → 03 Overview → 04 Side income → 05 Exports.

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

**PARKED — Income Profiles model (do not implement until user reopens):** replace flat Salary/Side-income split with **income profiles** — a profile per job/source (salary OR side income), multiple concurrent; payouts and payslips record into a profile; expenditures link to profiles for per-job tracking. Affects: data model, nav (sections become profile-aware), all record screens. User will call for this under "pending items."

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
