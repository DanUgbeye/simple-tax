/**
 * Seeds a running API (with a throwaway DATA_DIR) with the board's example
 * profile: Kora Labs (salaried), A.O. Studio and Weekend tutoring (freelance).
 *
 *   DATA_DIR=/tmp/simpletax-demo PORT=3201 WEB_ORIGINS=http://localhost:3200 node apps/api/dist/main.js
 *   tsx scripts/seed-demo.mts [http://127.0.0.1:3201]
 *
 * Demo profiles "Adaeze Okafor" (passcode 246810) and "Tunde Balogun" (passcode 135790).
 * Test data only.
 */
const B = process.argv[2] ?? "http://127.0.0.1:3201";
const PASSCODE = "246810";

async function call(method: string, p: string, body?: unknown, session?: string) {
  const res = await fetch(B + p, {
    method,
    headers: { ...(body !== undefined && !(body instanceof FormData) ? { "content-type": "application/json" } : {}), ...(session ? { "x-session-id": session } : {}) },
    body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${method} ${p} → ${res.status} ${JSON.stringify(json)}`);
  return json;
}
const form = (fields: Record<string, string | number>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, String(v));
  return f;
};

const { sessionId: s } = await call("POST", "/profiles", {
  name: "Adaeze Okafor", currency: "NGN", passcode: PASSCODE, hint: "even numbers", recoveryCode: "DEM23-4567A-BCDEF-GHJKM-NPQRS",
});

const kora = await call("POST", "/sources", { type: "salaried", name: "Kora Labs", employer: "Kora Labs", employmentType: "full-time", notes: "Product designer" }, s);
const studio = await call("POST", "/sources", { type: "freelance", name: "A.O. Studio", businessName: "A.O. Studio Ltd", notes: "Brand and web design" }, s);
const tutoring = await call("POST", "/sources", { type: "freelance", name: "Weekend tutoring", notes: "Private lessons" }, s);

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
for (const [i, m] of months.entries()) {
  const gross = i === 11 ? 705000 : 650000; // a December bonus
  await call("POST", "/salary", form({ sourceId: kora.id, taxYear: 2026, periodLabel: `${m} 2026`, grossPayNaira: gross, payeDeductedNaira: 51033.33, pensionNaira: 0 }), s);
}
await call("POST", "/expenses", form({ sourceId: kora.id, date: "2026-09-20", description: "Laptop repair (work machine)", amountNaira: 18000, category: "equipment" }), s);

const payout = (sourceId: number, date: string, client: string, description: string, gross: number) =>
  call("POST", "/income", form({ sourceId, date, client, description, grossAmountNaira: gross }), s);
const north = await payout(studio.id, "2026-09-24", "Studio North", "Website implementation", 600000);
const lumen = await payout(studio.id, "2026-08-12", "Lumen Foods", "Product design sprint", 400000);
await payout(studio.id, "2026-07-08", "Fieldwork", "Brand consulting", 250000);
await payout(studio.id, "2026-05-02", "Kemi Bakes", "Logo refresh", 0); // saved without an amount (Flow 12)
const cost = (sourceId: number, date: string, description: string, amount: number, extra: Record<string, string | number> = {}) =>
  call("POST", "/expenses", form({ sourceId, date, description, amountNaira: amount, ...extra }), s);
await cost(studio.id, "2026-09-20", "Domain + hosting", 18000, { incomeId: north.id, vendor: "Namecheap", category: "software" });
await cost(studio.id, "2026-09-12", "Design software", 45000, { category: "software" });
await cost(studio.id, "2027-01-08", "Transport to site", 12000, { incomeId: north.id, category: "travel" });
await cost(studio.id, "2026-08-30", "Printer + ink", 20000, { category: "equipment" });
await cost(studio.id, "2026-08-14", "Contracted dev hours", 155000, { incomeId: lumen.id, category: "subcontractor" });

for (const [date, gross] of [["2026-03-07", 100000], ["2026-04-04", 100000], ["2026-06-06", 100000], ["2026-10-03", 100000]] as const) {
  await payout(tutoring.id, date, "Lessons", "Private lessons", gross);
}
await cost(tutoring.id, "2026-03-01", "Textbooks", 75000, { category: "materials" });

await call("POST", "/reliefs", { taxYear: 2026, type: "rent", detail: "Flat in Yaba", amountNaira: 1000000, expenseId: null }, s);
// A second profile, for Switch profile and the lock screen's picker.
const { sessionId: s2 } = await call("POST", "/profiles", {
  name: "Tunde Balogun", businessName: "Balogun Studio", currency: "NGN", passcode: "135790", recoveryCode: "TUN23-4567A-BCDEF-GHJKM-NPQRS",
});
await call("POST", "/sources", { type: "freelance", name: "Balogun Studio", businessName: "Balogun Studio" }, s2);
console.log(`seeded: "Adaeze Okafor" with 3 income sources, and "Tunde Balogun"`);
