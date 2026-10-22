import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";
import Module from "node:module";
import { eq } from "drizzle-orm";

// `server-only` deliberately throws outside Next's server runtime. Stub it so
// this harness can exercise the real pipeline.
const load = (Module as any)._load;
(Module as any)._load = function (req: string, ...rest: unknown[]) {
  return req === "server-only" ? {} : load.call(this, req, ...rest);
};

const { saveAttachment } = await import("../src/lib/attachments");
const { db, schema, UPLOAD_DIR } = await import("../src/lib/db");

// A sideways "photo" of a receipt: EXIF says rotate 90, so the pipeline must
// straighten it. Also oversized, so it must be downscaled.
const png = await sharp({
  create: { width: 3000, height: 1800, channels: 3, background: { r: 240, g: 240, b: 240 } },
}).withMetadata({ orientation: 6 }).png().toBuffer();

// A minimal, structurally valid single-page PDF.
const pdfSrc = `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj
4 0 obj<</Length 52>>stream
BT /F1 18 Tf 30 100 Td (RECEIPT NGN 75,000) Tj ET
endstream
endobj
5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
trailer<</Root 1 0 R/Size 6>>`;

const income = db.select().from(schema.income).limit(1).get();
if (!income) throw new Error("Seed an income row first (via the UI).");

const before = db.select().from(schema.attachments).all().length;

const fromImage = await saveAttachment(
  new File([new Uint8Array(png)], "receipt.png", { type: "image/png" }),
  { incomeId: income.id },
);
const fromPdf = await saveAttachment(
  new File([new Uint8Array(Buffer.from(pdfSrc, "latin1"))], "invoice.pdf", { type: "application/pdf" }),
  { incomeId: income.id },
);

for (const [label, rows] of [["image", fromImage], ["pdf", fromPdf]] as const) {
  for (const r of rows) {
    const full = path.join(UPLOAD_DIR, r.filename);
    const meta = await sharp(full).metadata();
    console.log(
      `${label.padEnd(6)} p${r.pageNumber}  ${r.originalName.padEnd(12)} -> ${r.mimeType}  ` +
      `${meta.width}x${meta.height}  ${(r.sizeBytes / 1024).toFixed(0)}KB  onDisk=${fs.existsSync(full)}`
    );
  }
}

const after = db.select().from(schema.attachments).all().length;
console.log(`\nrows inserted        ${after - before}`);

const img = await sharp(path.join(UPLOAD_DIR, fromImage[0].filename)).metadata();
// Source was landscape 3000x1800 with orientation=6; a correctly rotated
// result is portrait, then scaled down to fit the 2000px box.
console.log("EXIF rotation applied", img.height! > img.width! ? "PASS" : `FAIL (${img.width}x${img.height})`);
console.log("downscaled to <=2000 ", Math.max(img.width!, img.height!) <= 2000 ? "PASS" : "FAIL");
console.log("pdf -> jpeg          ", fromPdf.every((r) => r.mimeType === "image/jpeg") ? "PASS" : "FAIL");

// oversize guard
let rejected = false;
try {
  await saveAttachment(
    new File([new Uint8Array(26 * 1024 * 1024)], "huge.jpg", { type: "image/jpeg" }),
    { incomeId: income.id },
  );
} catch { rejected = true; }
console.log("oversize rejected    ", rejected ? "PASS" : "FAIL");

// cleanup so the dev DB isn't left with test junk
for (const r of [...fromImage, ...fromPdf]) {
  fs.rmSync(path.join(UPLOAD_DIR, r.filename), { force: true });
  db.delete(schema.attachments).where(eq(schema.attachments.id, r.id)).run();
}
console.log("cleaned up");
