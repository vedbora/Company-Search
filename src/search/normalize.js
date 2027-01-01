const LEGAL_WORDS = new Set(['pvt', 'private', 'ltd', 'limited']);
const CONNECTOR_WORDS = new Set(['and']);

/**
 * Clean a company name for comparison and grouping.
 * - lowercases
 * - treats "&" and "and" the same (stripped as connector word)
 * - removes punctuation
 * - strips Pvt / Private / Ltd / Limited
 * - keeps "India"
 */
export function normalizeName(value) {
  if (typeof value !== 'string') return '';

  const cleaned = value
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ');

  return cleaned
    .split(/\s+/)
    .filter((token) => token && !LEGAL_WORDS.has(token) && !CONNECTOR_WORDS.has(token))
    .join(' ');
}

/**
 * Remove spaces from an already-normalized name for missing-space matching.
 */
export function compactName(normalized) {
  if (typeof normalized !== 'string') return '';
  return normalized.replace(/\s+/g, '');
}

/**
 * Split a normalized name into tokens.
 */
export function tokenize(normalized) {
  if (!normalized) return [];
  return normalized.split(' ').filter(Boolean);
}

/**
 * Clean a company number by uppercasing and removing spaces, dashes, and punctuation.
 */
export function normalizeCompanyNumber(value) {
  if (typeof value !== 'string') return '';
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Stable grouping key for companies with near-identical names.
 * Legal endings (Pvt/Private/Ltd/Limited), punctuation, and "&"/"and" are ignored.
 * "India" is preserved, so "Foo Limited" and "Foo (India) Limited" are separate groups.
 */
export function groupKey(companyOrName) {
  const rawName =
    typeof companyOrName === 'string'
      ? companyOrName
      : companyOrName && typeof companyOrName.name === 'string'
        ? companyOrName.name
        : '';
  return normalizeName(rawName);
}
