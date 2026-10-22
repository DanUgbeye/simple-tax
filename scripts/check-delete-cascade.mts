import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";
import Module from "node:module";

const load = (Module as any)._load;
(Module as any)._load = function (r: string, ...a: unknown[]) { return r === "server-only" ? {} : load.call(this, r, ...a); };

const { saveAttachment } = await import("../src/lib/attachments");
const { db, schema, UPLOAD_DIR } = await import("../src/lib/db");

// Server actions can't be imported outside a request, so replicate exactly the
// purge-then-delete order the action uses.
const { eq } = await import("drizzle-orm");
const { deleteAttachment } = await import("../src/lib/attachments");

const png = await sharp({ create: { width: 400, height: 400, channels: 3, background: "#eee" } }).png().toBuffer();

const inc = db.insert(schema.income).values({
  date: "2099-01-01", taxYear: 2099, client: "Temp Co", grossAmount: 100000, whtDeducted: 0,
}).returning().get();

const saved = await saveAttachment(new File([new Uint8Array(png)], "temp.png", { type: "image/png" }), { incomeId: inc.id });
const file = path.join(UPLOAD_DIR, saved[0].filename);
console.log("created            ", fs.existsSync(file) ? "file on disk" : "MISSING");

for (const a of db.select().from(schema.attachments).where(eq(schema.attachments.incomeId, inc.id)).all()) {
  await deleteAttachment(a.id);
}
db.delete(schema.income).where(eq(schema.income.id, inc.id)).run();

const rows = db.select().from(schema.attachments).where(eq(schema.attachments.incomeId, inc.id)).all();
console.log("attachment rows    ", rows.length === 0 ? "PASS (0 left)" : `FAIL (${rows.length} left)`);
console.log("file removed       ", !fs.existsSync(file) ? "PASS (no orphan)" : "FAIL (orphaned on disk)");
console.log("income row removed ", !db.select().from(schema.income).where(eq(schema.income.id, inc.id)).get() ? "PASS" : "FAIL");

// No stray files left behind overall
const onDisk = fs.readdirSync(UPLOAD_DIR);
const known = new Set(db.select().from(schema.attachments).all().map((a) => a.filename));
const orphans = onDisk.filter((f) => !known.has(f));
console.log("orphan sweep       ", orphans.length === 0 ? "PASS (none)" : `FAIL (${orphans.join(", ")})`);
