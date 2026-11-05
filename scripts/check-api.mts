/**
 * End-to-end check of the profiles/encryption API against a throwaway data
 * folder. Seeds it with a copy of a pre-profiles database (if given) to
 * exercise migration 0001 and the legacy import.
 *
 *   pnpm --filter @simple-tax/api build
 *   tsx scripts/check-api.mts [path/to/pre-profiles.db] [path/to/uploads.tgz]
 */
import { spawn, execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const root = path.resolve(import.meta.dirname, "..");
// sharp is an API dependency, not a root one.
const sharp = createRequire(path.join(root, "apps/api/package.json"))("sharp") as typeof import("sharp");
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "simpletax-check-"));
fs.mkdirSync(path.join(dataDir, "uploads"));
const [legacyDb, legacyUploads] = process.argv.slice(2);
if (legacyDb) fs.copyFileSync(legacyDb, path.join(dataDir, "simple-tax.db"));
if (legacyUploads) execSync(`tar -xzf "${legacyUploads}" -C "${dataDir}"`);

const PORT = 3191;
const api = spawn("node", [path.join(root, "apps/api/dist/main.js")], {
  env: { ...process.env, DATA_DIR: dataDir, PORT: String(PORT), PBKDF2_ITERATIONS: "1000" },
  stdio: ["ignore", "pipe", "pipe"],
});
let log = "";
api.stdout.on("data", (d) => (log += d));
api.stderr.on("data", (d) => (log += d));

const B = `http://127.0.0.1:${PORT}`;
let failures = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${!ok && detail ? `  — ${detail}` : ""}`);
};
async function call(method: string, p: string, body?: unknown, session?: string) {
  const res = await fetch(B + p, {
    method,
    headers: { ...(body !== undefined && !(body instanceof FormData) ? { "content-type": "application/json" } : {}), ...(session ? { "x-session-id": session } : {}) },
    body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json: any = text;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, json, headers: res.headers };
}

const form = (fields: Record<string, string | number>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, String(v));
  return f;
};
const sqlite = (sql: string) =>
  execSync(`node -e "const D=require('${path.join(root, "apps/api/node_modules/better-sqlite3")}');const d=new D('${path.join(dataDir, "simple-tax.db")}');console.log(JSON.stringify(d.prepare(process.argv[1]).${sql.trim().toLowerCase().startsWith("select") ? "all" : "run"}()))" "${sql}"`).toString().trim();

try {
  for (let i = 0; i < 60; i++) {
    try { await fetch(`${B}/profiles`); break; } catch { await new Promise((r) => setTimeout(r, 250)); }
  }
  check("api starts and migrates", (await call("GET", "/profiles")).status === 200, log);
  check("records need a session", (await call("GET", "/years")).status === 401);

  const code = "7K2QW-9XM4T-B8NDR-P3V6H-C5Y9F";
  const created = await call("POST", "/profiles", { name: "Ada Obi", currency: "NGN", passcode: "123456", hint: "usual", recoveryCode: code });
  check("create profile", created.status === 201 && typeof created.json.sessionId === "string", JSON.stringify(created.json));
  const s1 = created.json.sessionId as string;

  if (legacyDb) {
    const years = (await call("GET", "/years", undefined, s1)).json.years as number[];
    const y = years.includes(2026) ? 2026 : years[0]!;
    const sum = (await call("GET", `/years/${y}/summary`, undefined, s1)).json;
    check("legacy rows imported into first profile", sum.incomes.length + sum.expenses.length + sum.salary.length > 0, JSON.stringify(sum).slice(0, 300));
    check("legacy year settings became reliefs", Array.isArray(sum.reliefs));
    const tables = execSync(`node -e "const D=require('${path.join(root, "apps/api/node_modules/better-sqlite3")}');console.log(new D('${path.join(dataDir, "simple-tax.db")}').prepare(\\"select name from sqlite_master where type='table' and name like 'legacy_%'\\").all().length)"`).toString().trim();
    check("legacy tables dropped after import", tables === "0", tables);
    const plain = fs.readdirSync(path.join(dataDir, "uploads")).filter((f) => f.endsWith(".jpg"));
    check("plaintext receipt files removed", plain.length === 0, plain.join(","));
  }

  // income sources
  const studio = (await call("POST", "/sources", { type: "freelance", name: "A.O. Studio", businessName: "A.O. Studio Ltd" }, s1)).json;
  const job = (await call("POST", "/sources", { type: "salaried", name: "Kora Labs", employer: "Kora Labs Ltd", employmentType: "full-time" }, s1)).json;
  check("create freelance and salaried sources", studio.id > 0 && job.id > 0 && job.employer === "Kora Labs Ltd" && studio.employer === null, JSON.stringify([studio, job]));
  check("payout needs a source", (await call("POST", "/income", form({ date: "2026-03-01", client: "X", grossAmountNaira: 1 }), s1)).status === 400);
  check("payout can't go in a salaried source", (await call("POST", "/income", form({ sourceId: job.id, date: "2026-03-01", client: "X", grossAmountNaira: 1 }), s1)).status === 400);

  // records are encrypted at rest
  const inc = await call("POST", "/income", (() => { const f = new FormData(); f.set("sourceId", String(studio.id)); f.set("date", "2026-03-14"); f.set("client", "Zenith SecretCo"); f.set("grossAmountNaira", "180000"); f.set("whtDeductedNaira", "0"); return f; })(), s1);
  check("create payout", inc.status === 201, JSON.stringify(inc.json));
  const raw = fs.readFileSync(path.join(dataDir, "simple-tax.db"));
  const wal = fs.existsSync(path.join(dataDir, "simple-tax.db-wal")) ? fs.readFileSync(path.join(dataDir, "simple-tax.db-wal")) : Buffer.alloc(0);
  check("client name not stored in plaintext", !raw.includes("SecretCo") && !wal.includes("SecretCo"));

  const exp = await call("POST", "/expenses", (() => { const f = new FormData(); f.set("sourceId", String(studio.id)); f.set("date", "2027-01-05"); f.set("description", "Subcontractor"); f.set("amountNaira", "75000"); f.set("category", "subcontractor"); f.set("incomeId", String(inc.json.id)); return f; })(), s1);
  check("create cross-year linked expense", exp.status === 201 && exp.json.incomeId === inc.json.id, JSON.stringify(exp.json));
  const list = await call("GET", "/years/2026/income", undefined, s1);
  check("cross-year cost counted against its job", list.json.find((r: any) => r.id === inc.json.id)?.crossYearExpenseIds?.length === 1);

  // receipts: encrypted on disk, decrypted for the owner only
  const png = await sharp({ create: { width: 300, height: 200, channels: 3, background: "#ddd" } }).png().toBuffer();
  const up = new FormData();
  for (const [k, v] of Object.entries({ sourceId: String(studio.id), date: "2026-03-14", client: "Zenith SecretCo", grossAmountNaira: "180000", whtDeductedNaira: "0" })) up.set(k, v);
  up.append("files", new File([new Uint8Array(png)], "receipt.png", { type: "image/png" }));
  check("attach receipt", (await call("PUT", `/income/${inc.json.id}`, up, s1)).status === 200);
  const atts = (await call("GET", `/attachments?incomeId=${inc.json.id}`, undefined, s1)).json;
  const file = atts[0]?.filename as string;
  const onDisk = fs.readFileSync(path.join(dataDir, "uploads", file));
  check("receipt encrypted on disk", onDisk[0] !== 0xff || onDisk[1] !== 0xd8);
  const img = await fetch(`${B}/files/${file}?s=${s1}`);
  const bytes = Buffer.from(await img.arrayBuffer());
  check("receipt decrypts for owner", img.status === 200 && bytes[0] === 0xff && bytes[1] === 0xd8);
  check("receipt hidden without session", (await fetch(`${B}/files/${file}`)).status === 401);
  check("bad upload type rejected with 400", (await (async () => { const f = new FormData(); for (const [k, v] of Object.entries({ sourceId: String(studio.id), date: "2026-03-14", client: "X", grossAmountNaira: "1", whtDeductedNaira: "0" })) f.set(k, v); f.append("files", new File(["hi"], "notes.txt", { type: "text/plain" })); return call("POST", "/income", f, s1); })()).status === 400);

  // per-source tax rules (spec §9)
  const slip = await call("POST", "/salary", form({ sourceId: job.id, taxYear: 2026, periodLabel: "Jan 2026", grossPayNaira: 650000, payeDeductedNaira: 52000 }), s1);
  check("payslip takes employer from its source", slip.status === 201 && slip.json.employer === "Kora Labs Ltd" && slip.json.employmentType === "full-time", JSON.stringify(slip.json));
  check("payslip can't go in a freelance source", (await call("POST", "/salary", form({ sourceId: studio.id, taxYear: 2026, periodLabel: "Feb", grossPayNaira: 1 }), s1)).status === 400);
  await call("POST", "/expenses", form({ sourceId: job.id, date: "2026-09-20", description: "Laptop repair", amountNaira: 18000 }), s1);
  check("expense can't link a payout of another source", (await call("POST", "/expenses", form({ sourceId: job.id, date: "2026-09-20", description: "X", amountNaira: 1, incomeId: inc.json.id }), s1)).status === 400);
  const tutoring = (await call("POST", "/sources", { type: "freelance", name: "Weekend tutoring" }, s1)).json;
  await call("POST", "/income", form({ sourceId: tutoring.id, date: "2026-04-01", client: "Lessons", grossAmountNaira: 50000 }), s1);
  await call("POST", "/expenses", form({ sourceId: tutoring.id, date: "2026-04-02", description: "Books", amountNaira: 200000 }), s1);
  const ps = (await call("GET", "/years/2026/summary", undefined, s1)).json;
  const bySource = (id: number) => ps.sources.find((x: any) => x.id === id);
  check("salaried expenses tracked, not deducted", bySource(job.id)?.costs === 1800000 && bySource(job.id)?.deductibleCosts === 0 && bySource(job.id)?.net === 65000000 - 1800000, JSON.stringify(bySource(job.id)));
  const freelanceProfit = ps.sources.filter((x: any) => x.type === "freelance").reduce((n: number, x: any) => n + x.contribution, 0);
  check("a source's loss doesn't cross sources", bySource(tutoring.id)?.contribution === 0 && ps.tax.sideIncomeProfit === freelanceProfit, JSON.stringify([ps.tax.sideIncomeProfit, freelanceProfit]));
  check("tax shares add up to the tax", ps.tax.configMissing || ps.sources.reduce((n: number, x: any) => n + x.taxShare, 0) === ps.tax.taxDue, JSON.stringify(ps.sources.map((x: any) => x.taxShare)));
  check("credits stay with their source", bySource(job.id)?.credits === 5200000 && bySource(studio.id)?.credits === 0);
  check("non-empty source can't be deleted", (await call("DELETE", `/sources/${tutoring.id}`, undefined, s1)).status === 409);
  check("archive a source", (await call("PUT", `/sources/${tutoring.id}`, { name: "Weekend tutoring", archived: true }, s1)).json.archived === true);
  const moved = await call("PUT", `/income/${inc.json.id}`, form({ sourceId: tutoring.id, date: "2026-03-14", client: "Zenith SecretCo", grossAmountNaira: 180000 }), s1);
  const followed = (await call("GET", `/expenses/${exp.json.id}`, undefined, s1)).json;
  check("moving a payout takes its linked expenses", moved.json.sourceId === tutoring.id && followed.sourceId === tutoring.id, JSON.stringify([moved.json.sourceId, followed.sourceId]));
  await call("PUT", `/income/${inc.json.id}`, form({ sourceId: studio.id, date: "2026-03-14", client: "Zenith SecretCo", grossAmountNaira: 180000 }), s1);
  const empty = (await call("POST", "/sources", { type: "freelance", name: "Nothing yet" }, s1)).json;
  check("empty source can be deleted", (await call("DELETE", `/sources/${empty.id}`, undefined, s1)).status === 200);

  // rows from before sources get them at unlock
  sqlite(`update employment set source_id = null`);
  sqlite(`update income set source_id = null`);
  sqlite(`update expenses set source_id = null`);
  sqlite(`delete from income_sources where id in (${job.id}, ${tutoring.id})`);
  await call("POST", "/sessions/lock", undefined, s1);
  const s1b = (await call("POST", "/sessions", { profileId: created.json.profile.id, passcode: "123456" })).json.sessionId as string;
  const after = (await call("GET", "/years/2026/summary", undefined, s1b)).json;
  const names = after.sources.map((x: any) => `${x.type}:${x.name}`).sort();
  // Payouts all go to the profile's first freelance source ("Side income" when legacy rows were imported).
  check("unlock assigns sources to old rows", sqlite("select count(*) n from income where source_id is null") === '[{"n":0}]' && names.includes("salaried:Kora Labs Ltd") && new Set(after.incomes.map((x: any) => x.sourceId)).size === 1, JSON.stringify(names));

  // reliefs feed the tax engine
  check("add rent relief", (await call("POST", "/reliefs", { taxYear: 2026, type: "rent", detail: "Flat", amountNaira: 3000000, expenseId: null }, s1b)).status === 201);
  const sum = (await call("GET", "/years/2026/summary", undefined, s1b)).json;
  check("rent relief applied (20% capped)", sum.tax.rentRelief === 50000000 || sum.tax.configMissing, String(sum.tax.rentRelief));
  check("tax review marks bands verified", (await call("PUT", "/years/2026/tax-review", { reviewed: true }, s1b)).json.reviewedAt !== null && (await call("GET", "/years/2026/summary", undefined, s1b)).json.tax.verified === true);

  // partial export by source
  const px = await call("POST", "/exports", { years: [2026], includeReceipts: false, sourceIds: [studio.id] }, s1b);
  let pst = px.json;
  for (let i = 0; i < 40 && pst.status === "generating"; i++) { await new Promise((r) => setTimeout(r, 250)); pst = (await call("GET", "/exports", undefined, s1b)).json.find((e: any) => e.id === px.json.id); }
  check("partial export by source is ready", pst.status === "ready" && JSON.stringify(pst.sourceIds) === JSON.stringify([studio.id]), JSON.stringify(pst));

  // second profile can't see the first one's records
  const other = await call("POST", "/profiles", { name: "Tunde B", currency: "USD", passcode: "654321", recoveryCode: "23456-789AB-CDEFG-HJKMN-PQRST" });
  const s2 = other.json.sessionId as string;
  check("second profile starts empty", (await call("GET", "/years/2026/income", undefined, s2)).json.length === 0);
  check("cannot read another profile's payout", (await call("GET", `/income/${inc.json.id}`, undefined, s2)).status === 404);
  check("cannot read another profile's receipt", (await fetch(`${B}/files/${file}?s=${s2}`)).status === 404);

  // lock, unlock, attempts
  check("lock ends session", (await call("POST", "/sessions/lock", undefined, s1b)).status === 200 && (await call("GET", "/years", undefined, s1b)).status === 401);
  const pid = created.json.profile.id as string;
  const wrong = await call("POST", "/sessions", { profileId: pid, passcode: "000000" });
  check("wrong passcode → 403 with attempts left", wrong.status === 403 && wrong.json.attemptsLeft === 4, JSON.stringify(wrong.json));
  for (let i = 0; i < 4; i++) await call("POST", "/sessions", { profileId: pid, passcode: "000000" });
  const cooled = await call("POST", "/sessions", { profileId: pid, passcode: "123456" });
  check("5 failures → cooldown even for the right passcode", cooled.status === 403 && cooled.json.retryAfterMs > 0, JSON.stringify(cooled.json));
  check("hint is public", (await call("GET", `/profiles/${pid}/hint`)).json.hint === "usual");

  // recovery re-wraps the key; data survives
  await new Promise((r) => setTimeout(r, 0));
  // cooldown is 30s; recovery is also rate-limited, so test it on the second profile
  const rec = await call("POST", "/sessions/recover", { profileId: other.json.profile.id, recoveryCode: "23456 789ab cdefg hjkmn pqrst", newPasscode: "111111" });
  check("recover with code (spaces/lowercase ok)", rec.status === 200, JSON.stringify(rec.json));
  check("new passcode works after recovery", (await call("POST", "/sessions", { profileId: other.json.profile.id, passcode: "111111" })).status === 200);
  check("old passcode rejected after recovery", (await call("POST", "/sessions", { profileId: other.json.profile.id, passcode: "654321" })).status === 403);

  // reveal / regenerate recovery code, change passcode
  const s3 = rec.json.sessionId as string;
  check("reveal recovery code", (await call("POST", "/profile/recovery-code", { passcode: "111111" }, s3)).json.recoveryCode === "23456-789AB-CDEFG-HJKMN-PQRST");
  const regen = (await call("POST", "/profile/recovery-code/regenerate", { passcode: "111111" }, s3)).json.recoveryCode as string;
  check("regenerate recovery code", /^[0-9A-Z]{5}(-[0-9A-Z]{5}){4}$/.test(regen) && regen !== "23456-789AB-CDEFG-HJKMN-PQRST");
  check("old recovery code stops working", (await call("POST", "/sessions/recover", { profileId: other.json.profile.id, recoveryCode: "23456-789AB-CDEFG-HJKMN-PQRST", newPasscode: "222222" })).status === 403);
  check("change passcode", (await call("POST", "/profile/passcode", { current: "111111", next: "333333" }, s3)).status === 200);
  check("profile settings update", (await call("PUT", "/profile", { currency: "GBP", autoLockMinutes: 5, hint: "" }, s3)).json.autoLockMinutes === 5);

  // exports: real encrypted PDF
  const ex = await call("POST", "/exports", { years: [2026], includeReceipts: true }, s3);
  let st = ex.json;
  for (let i = 0; i < 40 && st.status === "generating"; i++) { await new Promise((r) => setTimeout(r, 250)); st = (await call("GET", "/exports", undefined, s3)).json.find((e: any) => e.id === ex.json.id); }
  check("export becomes ready", st.status === "ready", JSON.stringify(st));
  const pdf = await fetch(`${B}/exports/${ex.json.id}/file?s=${s3}`);
  const pdfBytes = Buffer.from(await pdf.arrayBuffer());
  check("export downloads as PDF", pdf.status === 200 && pdfBytes.subarray(0, 5).toString() === "%PDF-");

  // backup → reset → restore
  const unlocked1 = await call("POST", "/sessions", { profileId: other.json.profile.id, passcode: "333333" });
  const s4 = unlocked1.json.sessionId as string;
  const bsrc = (await call("POST", "/sources", { type: "freelance", name: "Backup biz" }, s4)).json;
  await call("POST", "/income", (() => { const f = new FormData(); f.set("sourceId", String(bsrc.id)); f.set("date", "2026-05-01"); f.set("client", "BackupCo"); f.set("grossAmountNaira", "1000"); f.set("whtDeductedNaira", "0"); return f; })(), s4);
  const bk = await fetch(`${B}/backup?s=${s4}`);
  const bkBytes = Buffer.from(await bk.arrayBuffer());
  check("backup downloads", bk.status === 200 && bkBytes.length > 0);
  check("backup is encrypted", !bkBytes.includes("BackupCo"));
  check("reset needs passcode (403, session kept)", (await call("POST", "/profile/reset", { passcode: "000000" }, s4)).status === 403 && (await call("GET", "/years", undefined, s4)).status === 200);
  check("reset erases records", (await call("POST", "/profile/reset", { passcode: "333333" }, s4)).status === 200 && (await call("GET", "/years/2026/income", undefined, s4)).json.length === 0);
  const pf = new FormData(); pf.append("files", new File([bkBytes], "b.simpletax"));
  const prev = await call("POST", "/backup/preview", pf, s4);
  check("backup preview counts", prev.status === 200 && prev.json.counts.income === 1, JSON.stringify(prev.json));
  const rf = new FormData(); rf.set("passcode", "333333"); rf.append("files", new File([bkBytes], "b.simpletax"));
  check("restore brings records back", (await call("POST", "/backup/restore", rf, s4)).status === 200 && (await call("GET", "/years/2026/income", undefined, s4)).json[0]?.client === "BackupCo");
  const restoredSources = (await call("GET", "/sources", undefined, s4)).json;
  check("restore brings sources back", restoredSources.length === 1 && restoredSources[0].name === "Backup biz" && (await call("GET", "/years/2026/income", undefined, s4)).json[0]?.sourceId === restoredSources[0].id, JSON.stringify(restoredSources));
  const xf = new FormData(); xf.append("files", new File([bkBytes], "b.simpletax"));
  const s5 = (await call("POST", "/profiles", { name: "Third", currency: "NGN", passcode: "999999", recoveryCode: "ABCDE-FGHJK-MNPQR-STUVW-XYZ23" })).json.sessionId;
  check("another profile can't open the backup without a secret", (await call("POST", "/backup/preview", xf, s5)).json.code === "needs-secret");
  const wf = new FormData(); wf.set("secret", "000000"); wf.append("files", new File([bkBytes], "b.simpletax"));
  check("wrong secret doesn't open it", (await call("POST", "/backup/preview", wf, s5)).status === 400);
  const sf = new FormData(); sf.set("passcode", "999999"); sf.set("secret", regen.toLowerCase()); sf.append("files", new File([bkBytes], "b.simpletax"));
  check("another profile restores it with the recovery code", (await call("POST", "/backup/restore", sf, s5)).status === 200 && (await call("GET", "/years/2026/income", undefined, s5)).json[0]?.client === "BackupCo");

  // delete profile
  check("delete needs exact name", (await call("POST", "/profile/delete", { passcode: "333333", name: "tunde" }, s4)).status === 403);
  check("delete profile", (await call("POST", "/profile/delete", { passcode: "333333", name: "Tunde B" }, s4)).status === 200);
  check("deleted profile gone from picker", !(await call("GET", "/profiles")).json.some((p: any) => p.name === "Tunde B"));
  const leftovers = fs.readdirSync(path.join(dataDir, "exports")).filter((f) => f.startsWith(`export-${ex.json.id}-`));
  check("deleted profile's export files removed", leftovers.length === 0, leftovers.join(","));
} finally {
  api.kill();
  fs.rmSync(dataDir, { recursive: true, force: true });
}
console.log(failures === 0 ? "\nall checks passed" : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
