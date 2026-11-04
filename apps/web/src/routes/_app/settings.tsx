import { createFileRoute } from "@tanstack/react-router";
import { api } from "../../api";
import { Card, Field, YearPicker, inputClass, buttonClass, Empty } from "../../ui";
import { useFormSubmit } from "../../forms";
import { hasConfig, getConfig, formatMoney } from "@simple-tax/core";
import { useCurrency } from "@/lib/profile-context";

export const Route = createFileRoute("/_app/settings")({
  validateSearch: (search: Record<string, unknown>) => {
    const s: { year?: number } = {};
    if (search.year != null) s.year = Number(search.year);
    return s;
  },
  loaderDeps: ({ search: { year } }) => ({ year }),
  loader: async ({ deps }) => {
    const { years } = await api.call("listYears");
    const taxYear = deps.year ?? years[0]!;
    const settings = await api.call("getSettings", { params: { year: taxYear } });
    const cfg = hasConfig(taxYear) ? getConfig(taxYear) : null;
    return { years, taxYear, settings, cfg };
  },
  component: SettingsPage,
});

function SettingsPage() {
  const data = Route.useLoaderData();
  const submit = useFormSubmit();
  const currency = useCurrency();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Reliefs — {data.taxYear}</h1>
        <YearPicker years={data.years} current={data.taxYear} />
      </div>

      <Card title="Your inputs">
        <form
          onSubmit={(e) =>
            submit(e, (fields) => api.call("saveSettings", {
              params: { year: data.taxYear },
              body: {
                annualRentNaira: Number(fields.annualRent ?? 0),
                lifeAssuranceNaira: Number(fields.lifeAssurance ?? 0),
              },
            }))
          }
          className="grid gap-4 sm:grid-cols-2"
        >
          <Field
            label="Annual rent paid"
            hint={data.cfg
              ? `Relief is ${(data.cfg.rentRelief.rateOfAnnualRent * 100).toFixed(0)}% of this, capped at ${formatMoney(data.cfg.rentRelief.capKobo, currency)}.`
              : `No bracket file for ${data.taxYear} yet — this is stored and will apply once you add one.`}
          >
            <input name="annualRent" inputMode="decimal" defaultValue={data.settings.annualRent / 100} className={inputClass} />
          </Field>
          <Field label="Life assurance premiums">
            <input name="lifeAssurance" inputMode="decimal" defaultValue={data.settings.lifeAssurance / 100} className={inputClass} />
          </Field>
          <div className="sm:col-span-2">
            <button className={buttonClass}>Save</button>
          </div>
        </form>
      </Card>

      {!data.cfg ? (
        <Card title={`Bracket set in use — ${data.taxYear}`}>
          <Empty>
            No bracket file for {data.taxYear}. Add{" "}
            <code className="rounded bg-red-100 px-1">packages/core/src/configs/tax-{data.taxYear}.json</code> and register it
            in <code className="rounded bg-red-100 px-1">packages/core/src/tax.ts</code>. Your records for this year are
            unaffected — only the estimate is withheld.
          </Empty>
        </Card>
      ) : (
        <Card title={`Bracket set in use — ${data.cfg.regime}`}>
          <p className="mb-3 text-sm text-neutral-600">
            These come from{" "}
            <code className="rounded bg-neutral-100 px-1">packages/core/src/configs/tax-{data.cfg.taxYear}.json</code>.
            Edit that file to correct them — no code changes needed.
          </p>
          <table className="w-full text-sm">
            <tbody>
              {(data.cfg.bands as Array<{ label: string; rate: number; upTo: number | null }>).map((b, i) => (
                <tr key={i} className="border-b border-neutral-100">
                  <td className="py-1.5">{b.label}</td>
                  <td className="py-1.5 text-right tabular-nums">{(b.rate * 100).toFixed(0)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className={`mt-4 rounded-md p-3 text-sm ${data.cfg.verified ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-900"}`}>
            {data.cfg.verified
              ? `Verified against ${data.cfg.sourceUrl} on ${data.cfg.lastVerified}.`
              : `Not yet verified. Check these against ${data.cfg.sourceUrl}, then set "verified": true and "lastVerified" in the config file.`}
          </p>
        </Card>
      )}
    </div>
  );
}
