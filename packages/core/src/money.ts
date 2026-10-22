/**
 * All money is stored as INTEGER kobo. 1 naira = 100 kobo.
 * Dates are ISO "YYYY-MM-DD" strings; the Nigerian tax year is the calendar
 * year, so `taxYear` is always derivable from the first 4 characters.
 */

export const toKobo = (naira: number) => Math.round(naira * 100);
export const toNaira = (kobo: number) => kobo / 100;

export function formatNaira(kobo: number): string {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 2,
  }).format(kobo / 100);
}
