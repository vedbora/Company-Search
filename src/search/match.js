/**
 * Optimal String Alignment (Damerau-Levenshtein variant) distance.
 * Counts deletion, insertion, substitution, and adjacent swap each as cost 1.
 * Stops early and returns maxDistance + 1 when the distance definitely exceeds maxDistance.
 */
export function editDistance(a, b, maxDistance = Infinity) {
  const lenA = a.length;
  const lenB = b.length;

  if (a === b) return 0;
  if (Math.abs(lenA - lenB) > maxDistance) return maxDistance + 1;
  if (lenA === 0) return lenB <= maxDistance ? lenB : maxDistance + 1;
  if (lenB === 0) return lenA <= maxDistance ? lenA : maxDistance + 1;

  // Keep three rolling rows for O(min(lenA, lenB))? Keep 2D for clarity on short strings (<= 100).
  const dp = Array.from({ length: lenA + 1 }, () => new Array(lenB + 1).fill(0));

  for (let i = 0; i <= lenA; i += 1) dp[i][0] = i;
  for (let j = 0; j <= lenB; j += 1) dp[0][j] = j;

  for (let i = 1; i <= lenA; i += 1) {
    let rowMin = Infinity;
    const chA = a[i - 1];

    for (let j = 1; j <= lenB; j += 1) {
      const chB = b[j - 1];
      const cost = chA === chB ? 0 : 1;

      let best = Math.min(
        dp[i - 1][j] + 1,      // deletion
        dp[i][j - 1] + 1,      // insertion
        dp[i - 1][j - 1] + cost // substitution
      );

      // adjacent transposition
      if (i > 1 && j > 1 && chA === b[j - 2] && a[i - 2] === chB) {
        best = Math.min(best, dp[i - 2][j - 2] + 1);
      }

      dp[i][j] = best;
      if (best < rowMin) rowMin = best;
    }

    if (rowMin > maxDistance) return maxDistance + 1;
  }

  return dp[lenA][lenB];
}

function allowedTokenDistance(queryLen, targetLen) {
  const minLen = Math.min(queryLen, targetLen);
  const maxLen = Math.max(queryLen, targetLen);

  // Very short tokens must match exactly or as prefixes, not fuzzy edits.
  if (minLen < 3 || maxLen < 4) return 0;
  if (maxLen <= 6) return 1;
  return 2;
}

function allowedCompactDistance(queryLen, targetLen) {
  const minLen = Math.min(queryLen, targetLen);
  const maxLen = Math.max(queryLen, targetLen);

  if (minLen < 4) return 0;
  if (maxLen <= 7) return 1;
  return 2;
}

/**
 * Find the best assignment matching each query token to a distinct target token.
 * Backtracking over small token lists (company names have ~2-5 words).
 */
function matchTokens(queryTokens, targetTokens) {
  if (queryTokens.length === 0 || queryTokens.length > targetTokens.length) {
    return null;
  }

  const used = new Array(targetTokens.length).fill(false);
  let best = null;

  function search(qIdx, totalEdits, exactCount, prefixCount, inOrder) {
    if (qIdx === queryTokens.length) {
      const scoreTuple = {
        totalEdits,
        exactCount,
        prefixCount,
        inOrder,
      };
      if (
        !best ||
        scoreTuple.totalEdits < best.totalEdits ||
        (scoreTuple.totalEdits === best.totalEdits && scoreTuple.exactCount > best.exactCount) ||
        (scoreTuple.totalEdits === best.totalEdits &&
          scoreTuple.exactCount === best.exactCount &&
          scoreTuple.prefixCount > best.prefixCount) ||
        (scoreTuple.totalEdits === best.totalEdits &&
          scoreTuple.exactCount === best.exactCount &&
          scoreTuple.prefixCount === best.prefixCount &&
          scoreTuple.inOrder &&
          !best.inOrder)
      ) {
        best = scoreTuple;
      }
      return;
    }

    // Prune branches that cannot beat current best edit count
    if (best && totalEdits > best.totalEdits) return;

    const qTok = queryTokens[qIdx];

    for (let tIdx = 0; tIdx < targetTokens.length; tIdx += 1) {
      if (used[tIdx]) continue;

      const tTok = targetTokens[tIdx];
      let matched = false;
      let edits = 0;
      let isExact = 0;
      let isPrefix = 0;

      if (qTok === tTok) {
        matched = true;
        isExact = 1;
      } else if (tTok.startsWith(qTok)) {
        matched = true;
        isPrefix = 1;
      } else {
        const maxDist = allowedTokenDistance(qTok.length, tTok.length);
        if (maxDist > 0) {
          const dist = editDistance(qTok, tTok, maxDist);
          const maxLen = Math.max(qTok.length, tTok.length);
          if (dist <= maxDist && dist / maxLen <= 0.34) {
            matched = true;
            edits = dist;
          }
        }
      }

      if (!matched) continue;

      used[tIdx] = true;
      search(
        qIdx + 1,
        totalEdits + edits,
        exactCount + isExact,
        prefixCount + isPrefix,
        inOrder && tIdx === qIdx
      );
      used[tIdx] = false;
    }
  }

  search(0, 0, 0, 0, true);
  return best;
}

/**
 * Match a normalized query against a normalized company name (current or old).
 * Returns { matchType: 'exact' | 'prefix' | 'fuzzy', score: number } or null.
 */
export function matchName(preparedQuery, target) {
  const { normalized, compact, tokens } = preparedQuery;
  if (!normalized || !target.normalized) return null;

  const coverageBonus = Math.round((compact.length / target.compact.length) * 40);

  // 1. Exact matches (spaced first, then missing/extra spaces with zero typos)
  if (normalized === target.normalized) {
    return { matchType: 'exact', score: 1000 };
  }
  if (compact === target.compact) {
    return { matchType: 'exact', score: 950 };
  }

  // 2. Direct string prefix (e.g., "manthan logi", "manthan logistics" vs "... india")
  if (target.normalized.startsWith(normalized)) {
    return { matchType: 'prefix', score: 850 + coverageBonus };
  }
  if (compact.length >= 3 && target.compact.startsWith(compact)) {
    return { matchType: 'prefix', score: 800 + coverageBonus };
  }

  // 3. Token-based matching (partial words, reordered words, typos)
  const tokenMatch = matchTokens(tokens, target.tokens);
  if (tokenMatch && tokenMatch.totalEdits === 0) {
    // No typos: exact word(s) or word-prefix match
    if (tokenMatch.exactCount === tokens.length && tokens.length === target.tokens.length) {
      // Same words, just reordered (e.g. "logistics manthan")
      return { matchType: 'prefix', score: 760 };
    }
    if (tokenMatch.inOrder) {
      // Leading words in order with prefix (e.g. "manth logi")
      return { matchType: 'prefix', score: 780 + coverageBonus };
    }
    if (tokenMatch.exactCount === tokens.length) {
      // Exact subset / non-leading word (e.g. "logistics")
      return { matchType: 'prefix', score: 720 + coverageBonus };
    }
    // Non-leading or reordered prefix words (e.g. "logi manth")
    return { matchType: 'prefix', score: 700 + coverageBonus };
  }

  if (tokenMatch && tokenMatch.totalEdits > 0) {
    const ratio = tokenMatch.totalEdits / Math.max(compact.length, 1);
    const score = Math.round(520 - tokenMatch.totalEdits * 60 + coverageBonus - ratio * 40);
    return { matchType: 'fuzzy', score };
  }

  // 4. Compact fuzzy matching (missing spaces + typos, including prefix windows of target words)
  if (compact.length >= 5) {
    let bestDist = Infinity;
    let bestLen = target.compact.length;

    // Check full target compact name and leading word-group prefixes (handles "bluepeakinfa" vs "bluepeakinfriaindia").
    // Only run when word counts differ (missing/extra spaces), so aligned multi-word queries
    // cannot bypass strict per-word typo limits (e.g. "manthan logistics" vs "aarohan logistics").
    let prefix = '';
    for (let i = 0; i < target.tokens.length; i += 1) {
      prefix += target.tokens[i];
      if (tokens.length === i + 1) continue;
      const maxDist = allowedCompactDistance(compact.length, prefix.length);
      if (maxDist === 0) continue;

      const dist = editDistance(compact, prefix, maxDist);
      const maxLen = Math.max(compact.length, prefix.length);
      if (dist <= maxDist && dist / maxLen <= 0.25) {
        if (dist < bestDist || (dist === bestDist && prefix.length < bestLen)) {
          bestDist = dist;
          bestLen = prefix.length;
        }
      }
    }

    if (bestDist < Infinity) {
      const ratio = bestDist / Math.max(compact.length, bestLen);
      const prefixBonus = bestLen === target.compact.length ? 30 : 0;
      const score = Math.round(480 - bestDist * 65 + prefixBonus - ratio * 60);
      return { matchType: 'fuzzy', score };
    }
  }

  return null;
}

/**
 * Match a normalized query against a normalized company number (CIN).
 * Ignores spaces, dashes, and case (handled in normalizeCompanyNumber).
 * Allows up to 2 typos (wrong/missing/extra/swapped) on near-complete numbers.
 */
export function matchCompanyNumber(normQuery, normNumber) {
  if (!normQuery || !normNumber) return null;

  if (normQuery === normNumber) {
    return { matchType: 'exact', score: 1000 };
  }

  // Avoid matching a lone letter like "U" against all 600 companies.
  const hasDigit = /\d/.test(normQuery);
  if (!hasDigit) return null;

  if (normQuery.length >= 4 && normNumber.startsWith(normQuery)) {
    const coverageBonus = Math.round((normQuery.length / normNumber.length) * 40);
    return { matchType: 'prefix', score: 850 + coverageBonus };
  }

  // Near-complete number typo tolerance (within 2 chars of the full number length).
  const isNearComplete =
    normNumber.length >= 10 &&
    normQuery.length >= normNumber.length - 2 &&
    normQuery.length <= normNumber.length + 2;

  if (isNearComplete) {
    const maxDist = 2;
    const dist = editDistance(normQuery, normNumber, maxDist);
    if (dist <= maxDist) {
      return { matchType: 'fuzzy', score: 520 - dist * 80 };
    }
  }

  return null;
}
