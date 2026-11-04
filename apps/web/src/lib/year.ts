/**
 * The selected tax year is a session-wide lens (doc §2 · Global state): pick
 * 2025 on Expenses and Salary opens on 2025 too. In memory only, like the
 * session; a URL's ?year= always wins and becomes the new selection.
 */
let selected: number | null = null;

export function resolveYear(fromUrl: number | undefined, available: number[]): number {
  const year = fromUrl ?? selected ?? available[0] ?? new Date().getFullYear();
  selected = year;
  return year;
}

export const clearSelectedYear = () => {
  selected = null;
};
