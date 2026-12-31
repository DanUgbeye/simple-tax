# SimpleTax

Local-only record of salary, side income, expenses and reliefs, producing an
estimated Nigerian personal income tax position and a PDF report with receipts
attached. Several people can keep separate, passcode-protected profiles on one
machine.

**This produces estimates. It is not tax advice and not a filing tool.**

## Layout

A pnpm + Turborepo monorepo, all TypeScript:

```
apps/
  web/            TanStack Start (frontend)
  api/            NestJS (REST backend)
packages/
  core/           shared types, zod v4 schemas, tax engine + band configs
  db/             drizzle schema, sqlite client, migrations
  registry/       per-route REST contracts (zod request/response schemas + client)
data/             SQLite database + uploaded receipts (gitignored — yours alone)
```

The frontend never talks to the database; it speaks only the routes defined in
`packages/registry`. Both sides validate against the same zod schemas, so a wire
format drift fails loudly instead of rendering nonsense.

## Run it

```bash
pnpm install
pnpm dev          # api on :3001 (migrates on start), web on :3000
```

Everything lives in `data/`. That folder is gitignored — it's your financial
records, keep it off any remote. Override its location with `DATA_DIR`.

### Profiles and encryption

- Open the app and create a profile: name, currency, a 6-digit passcode and a
  **recovery code**. Write the recovery code down — with neither it nor the
  passcode, that profile's data cannot be decrypted by anyone.
- Names, notes and amounts are stored encrypted with a per-profile key; receipts
  and exported PDFs are encrypted on disk too. The key only exists unwrapped in
  the API's memory while a profile is unlocked. Reloading the app locks it.
- **Upgrading from a version without profiles:** the first profile you create
  inherits the existing records (they're re-encrypted on the spot). Take a copy of
  `data/` first.
- **Backups** (Settings → Backup & restore) are encrypted. They open in the same
  profile directly, or in any profile — say on a new machine — with the passcode or
  recovery code the profile had when the backup was made. Keep that code with them.

## Releasing

Work goes to `development`, then by pull request to `staging` (betas) and `main` (releases).
See [docs/releasing.md](docs/releasing.md).

## Before you trust a number

The tax bands live in `packages/core/src/configs/tax-2026.json` and ship
**unverified**. Check every figure against FIRS, then set `"verified": true` and
`"lastVerified"`. Until you do, the app shows an amber warning on the overview and
stamps the export as unverified.

The bands are data, not code — correcting them never requires touching the engine.

A year with **no** bracket file is a normal state, not a crash — an expense paid in
January creates next year's records long before that year's bands exist. Those years
still list and total your records, but the tax figure reads `unavailable`. The app never
falls back to another year's brackets, because a confident number computed from the wrong
rules is worse than no number.

## How the numbers work

Nigerian PIT is assessed on *aggregate* income, so salary and side-income profit are
added together and run through one set of bands. You cannot compute tax on each
separately and add the results — that would understate the top band.

```
  employment gross
+ (side income gross − deductible expenses)     ← taxed on profit, not gross
= total income
− pension, NHF, NHIS, life assurance
− rent relief (20% of annual rent, capped)
= taxable income → bands → tax due
− PAYE already deducted, WHT already withheld
= balance to pay
```

### The gross-vs-net case

If a client pays you ₦150,000 and ₦75,000 of it goes straight to a subcontractor,
record it as **income ₦150,000** plus an **expense of ₦75,000 linked to that income** —
not as income of ₦75,000.

Your taxable figure is ₦75,000 either way, but the linked version keeps the trail:
the ₦150,000 matches your bank statement, and the ₦75,000 carries its own receipt.
Netting it down silently leaves an unexplained gap between your records and your account.

Expenses with no link are general overheads. Still deductible, just not tied to one job.

### Costs that cross a tax year

Paid in December, subcontractor paid in January? The link survives, and the two views
answer different questions on purpose:

- **The job's page** shows *all* its costs whenever paid, so `net` is what you actually
  kept on that job. Off-year costs are badged `deducted in <year>`.
- **The tax computation** deducts each cost in the year it was **paid** — so the
  overview's deduction for the earlier year is smaller. Both numbers are correct; the
  income page banner and the PDF both say so explicitly rather than leaving you to
  reconcile them.

The "against which job?" dropdown always includes the currently-linked job even when it
belongs to another year. Without that the stored link has no matching option, the select
silently reads as "Not linked", and saving the form destroys the link.

Money is stored as integer kobo throughout. Never introduce floats.

## Export

`/report` renders the whole year — summary, workings, every transaction, then all
receipts as images — and prints to PDF via the browser dialog. Receipts you upload are
converted to JPEGs on the way in (one image per PDF page), so the export is a pure
layout problem.

## Scripts

| command | what it does |
| --- | --- |
| `pnpm dev` | run api + web together via turbo |
| `pnpm build` / `typecheck` / `lint` | across every package |
| `pnpm db:generate` | regenerate migrations after editing `packages/db/src/schema.ts` |
| `pnpm db:migrate` | apply migrations to `data/simple-tax.db` |
| `pnpm check:tax` | run the tax engine against a worked example |
| `pnpm --filter @simple-tax/api build && pnpm exec tsx scripts/check-api.mts [old.db] [uploads.tgz]` | 45 end-to-end API checks in a throwaway data folder (49 when seeded with a pre-profiles database, which also tests the migration and import) |

## Editing

Every record has an **edit** link. The edit page prefills the current values, lets you
add more receipts, and shows the existing ones with a **remove** button each.

Deleting a record removes its receipt files from disk as well as the rows —
the foreign key only cascades the rows, so the files are purged explicitly first.

Re-pointing an expense between "linked to a job" and "general overhead" is just the
dropdown on its edit page; both remain deductible, so your tax total won't move.

## Postgres, later

SQLite stays until further notice; `@simple-tax/db` isolates drizzle usage behind one
package, so the swap touches schema imports and the client factory — not callers.

## Not built yet

- Phone access — deliberately local-first; adding it means auth and non-local file storage
- Bracket files beyond 2026 (add `packages/core/src/configs/tax-YYYY.json`, register it in `packages/core/src/tax.ts`)
