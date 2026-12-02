/**
 * Shared multi-select filtering helpers used across frontend modules and API routes.
 */

/**
 * Parse a query param that may appear multiple times or as a comma-separated list.
 * Returns an array of trimmed, non-empty strings (ignoring 'ALL').
 */
export function parseMultiParam(
  searchParams: URLSearchParams,
  key: string
): string[] {
  const rawValues = searchParams.getAll(key);
  const out: string[] = [];
  for (const raw of rawValues) {
    for (const part of raw.split(',')) {
      const clean = part.trim();
      if (clean && clean.toUpperCase() !== 'ALL' && !out.includes(clean)) {
        out.push(clean);
      }
    }
  }
  return out;
}

/**
 * OR logic within a single multi-select filter:
 * - If `selected` is empty, no restriction is applied (returns true).
 * - Otherwise, returns true if `value` matches any entry in `selected`.
 */
export function matchesMultiFilter(
  selected: string[],
  value: string | undefined | null
): boolean {
  if (!selected || selected.length === 0) return true;
  if (value === undefined || value === null) return false;
  return selected.includes(value);
}
