import {
  compactName,
  groupKey,
  normalizeCompanyNumber,
  normalizeName,
  tokenize,
} from './normalize.js';
import { matchCompanyNumber, matchName } from './match.js';

export const MAX_QUERY_LENGTH = 100;

const MATCH_TYPE_RANK = {
  exact: 3,
  prefix: 2,
  fuzzy: 1,
};

const FIELD_RANK = {
  company_number: 2,
  name: 2,
  old_name: 1,
};

function prepareName(raw) {
  const normalized = normalizeName(raw);
  return {
    normalized,
    compact: compactName(normalized),
    tokens: tokenize(normalized),
  };
}

function compareMatches(a, b) {
  const typeDiff = MATCH_TYPE_RANK[b.matchType] - MATCH_TYPE_RANK[a.matchType];
  if (typeDiff !== 0) return typeDiff;

  const fieldDiff = FIELD_RANK[b.matchedBy] - FIELD_RANK[a.matchedBy];
  if (fieldDiff !== 0) return fieldDiff;

  if (b.score !== a.score) return b.score - a.score;

  const nameDiff = (a.company.name || '').localeCompare(b.company.name || '');
  if (nameDiff !== 0) return nameDiff;

  return (a.company.company_number || '').localeCompare(b.company.company_number || '');
}

/**
 * Search companies by name, old_name, or company_number.
 * Pure function — never mutates the input array or company objects.
 *
 * Returns an array of:
 *   {
 *     company,      // original company object
 *     matchedBy,    // 'name' | 'old_name' | 'company_number'
 *     matchType,    // 'exact' | 'prefix' | 'fuzzy'
 *     score,        // higher is better within the same matchType
 *     groupKey,     // normalized current name (keeps "india", strips legal endings)
 *   }
 */
export function searchCompanies(companies, query) {
  if (!Array.isArray(companies) || typeof query !== 'string') {
    return [];
  }

  const trimmed = query.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_QUERY_LENGTH) {
    return [];
  }

  const normNumberQuery = normalizeCompanyNumber(trimmed);
  const preparedNameQuery = prepareName(trimmed);

  // Check exact company number match first: if found, return only that company.
  if (normNumberQuery.length > 0) {
    for (let i = 0; i < companies.length; i += 1) {
      const company = companies[i];
      if (!company) continue;
      const normNum = normalizeCompanyNumber(company.company_number);
      if (normNum && normNumberQuery === normNum) {
        return [
          {
            company,
            matchedBy: 'company_number',
            matchType: 'exact',
            score: 1000,
            groupKey: groupKey(company),
          },
        ];
      }
    }
  }

  // If query is only legal words / "&" / "and" / punctuation and not a numeric CIN query, return nothing.
  const hasNameQuery = preparedNameQuery.normalized.length > 0;
  const hasNumberQuery = normNumberQuery.length >= 4 && /\d/.test(normNumberQuery);
  if (!hasNameQuery && !hasNumberQuery) {
    return [];
  }

  const results = [];

  for (let i = 0; i < companies.length; i += 1) {
    const company = companies[i];
    if (!company) continue;

    const candidates = [];

    if (hasNumberQuery && company.company_number) {
      const numMatch = matchCompanyNumber(
        normNumberQuery,
        normalizeCompanyNumber(company.company_number)
      );
      if (numMatch) {
        candidates.push({
          company,
          matchedBy: 'company_number',
          matchType: numMatch.matchType,
          score: numMatch.score,
          groupKey: groupKey(company),
        });
      }
    }

    if (hasNameQuery) {
      const nameMatch = matchName(preparedNameQuery, prepareName(company.name));
      if (nameMatch) {
        candidates.push({
          company,
          matchedBy: 'name',
          matchType: nameMatch.matchType,
          score: nameMatch.score,
          groupKey: groupKey(company),
        });
      }

      if (company.old_name && typeof company.old_name === 'string' && company.old_name.trim()) {
        const oldNameMatch = matchName(preparedNameQuery, prepareName(company.old_name));
        if (oldNameMatch) {
          candidates.push({
            company,
            matchedBy: 'old_name',
            matchType: oldNameMatch.matchType,
            score: oldNameMatch.score,
            groupKey: groupKey(company),
          });
        }
      }
    }

    if (candidates.length > 0) {
      candidates.sort(compareMatches);
      results.push(candidates[0]);
    }
  }

  results.sort(compareMatches);
  return results;
}
