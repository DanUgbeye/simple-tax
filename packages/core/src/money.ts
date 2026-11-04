/**
 * All money is stored as INTEGER kobo. 1 naira = 100 kobo.
 * Dates are ISO "YYYY-MM-DD" strings; the Nigerian tax year is the calendar
 * year, so `taxYear` is always derivable from the first 4 characters.
 */

export const toKobo = (naira: number) => Math.round(naira * 100);
export const toNaira = (kobo: number) => kobo / 100;

/**
 * Formats an amount held in minor units (kobo, cents, …) in the profile's
 * currency. Every supported currency uses 2 decimal places, matching the
 * x100 storage convention above.
 */
export function formatMoney(minor: number, currency = "NGN"): string {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(minor / 100);
}

/** Splits a formatted amount for two-tier figures: "₦" · "1,250,000" · ".00". */
export function moneyParts(minor: number, currency = "NGN"): { symbol: string; whole: string; fraction: string; negative: boolean } {
  const parts = new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).formatToParts(minor / 100);
  const pick = (types: string[]) => parts.filter((p) => types.includes(p.type)).map((p) => p.value).join("");
  return {
    symbol: pick(["currency"]),
    whole: pick(["integer", "group"]),
    fraction: pick(["decimal", "fraction"]),
    negative: parts.some((p) => p.type === "minusSign"),
  };
}

export const formatNaira = (kobo: number) => formatMoney(kobo, "NGN");
