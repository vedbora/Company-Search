import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { groupKey, normalizeCompanyNumber, normalizeName, searchCompanies } from './index.js';

function loadCompaniesCsv() {
  const csvPath = path.resolve(process.cwd(), 'companies.csv');
  const raw = fs.readFileSync(csvPath, 'utf8').trim();
  const lines = raw.split(/\r?\n/);
  const headers = lines[0].split(',');

  return lines.slice(1).map((line) => {
    const values = line.split(',');
    const row = {};
    headers.forEach((h, i) => {
      row[h] = values[i] ?? '';
    });
    return row;
  });
}

const companies = loadCompaniesCsv();

describe('CSV sanity', () => {
  it('loads all 600 companies', () => {
    expect(companies).toHaveLength(600);
  });
});

describe('normalize and groupKey', () => {
  it('ignores case, punctuation, "&" vs "and", and legal endings while keeping "India"', () => {
    expect(normalizeName('Girnar Infra (India) Limited')).toBe('girnar infra india');
    expect(normalizeName('Girnar Infra Private Limited')).toBe('girnar infra');
    expect(normalizeName('Manthan Logistics Pvt. Ltd.')).toBe('manthan logistics');
    expect(normalizeName('Alpha & Beta Private Limited')).toBe(
      normalizeName('Alpha and Beta Ltd')
    );
    expect(normalizeName('  Pvt  Ltd  ')).toBe('');
    expect(normalizeName('  &  ')).toBe('');
    expect(normalizeCompanyNumber(' u63241-up 2023-ptc 100000 ')).toBe('U63241UP2023PTC100000');
  });

  it('keeps companies differing only by "India" in separate groups', () => {
    const indiaRow = companies.find((c) => c.company_number === 'U75355DL2019PLC103562');
    const plainRow = companies.find((c) => c.company_number === 'U67470KL2012PTC111371');
    expect(indiaRow.name).toBe('Girnar Infra (India) Limited');
    expect(plainRow.name).toBe('Girnar Infra Private Limited');
    expect(groupKey(indiaRow)).not.toBe(groupKey(plainRow));
    expect(groupKey(indiaRow)).toBe('girnar infra india');
    expect(groupKey(plainRow)).toBe('girnar infra');
  });

  it('lets Ltd and Private Limited share a group key without altering original names', () => {
    const pvt = companies.find((c) => c.company_number === 'U41667KA1994PTC104110');
    const ltd = companies.find((c) => c.company_number === 'U10105KL2018PLC137675');
    expect(pvt.name).toBe('Manthan Logistics Private Limited');
    expect(ltd.name).toBe('Manthan Logistics Limited');
    expect(groupKey(pvt)).toBe(groupKey(ltd));

    const results = searchCompanies(companies, 'manthan logistics');
    const pvtResult = results.find((r) => r.company.company_number === 'U41667KA1994PTC104110');
    const ltdResult = results.find((r) => r.company.company_number === 'U10105KL2018PLC137675');
    expect(pvtResult.company.name).toBe('Manthan Logistics Private Limited');
    expect(ltdResult.company.name).toBe('Manthan Logistics Limited');
  });

  it('treats "(India)" and "India" as the same group key', () => {
    const withParens = companies.find((c) => c.company_number === 'U89691DL2001PTC106302');
    const withoutParens = companies.find((c) => c.company_number === 'U80723TN2002PTC165623');
    expect(withParens.name).toBe('Indrayani Packaging (India) Private Limited');
    expect(withoutParens.name).toBe('Indrayani Packaging India Private Limited');
    expect(groupKey(withParens)).toBe(groupKey(withoutParens));
  });
});

describe('exact, normalization, and same-name companies', () => {
  it('returns all same-name companies AND the "India" variant when searching without "India"', () => {
    const results = searchCompanies(companies, 'manthan logistics');
    const cins = results.map((r) => r.company.company_number);

    // 6 exact Manthan Logistics (5 Private Limited + 1 Limited)
    expect(cins).toContain('U16488TG1997PTC100685');
    expect(cins).toContain('U41667KA1994PTC104110');
    expect(cins).toContain('U36240MH2012PTC125756');
    expect(cins).toContain('U10105KL2018PLC137675');
    expect(cins).toContain('U10578RJ2006PTC147813');
    expect(cins).toContain('U98736TG2000PTC157129');
    // Plus the separate "India" group
    expect(cins).toContain('U42931RJ2008PTC175761');

    const exact = results.filter((r) => r.matchType === 'exact');
    expect(exact).toHaveLength(6);
    expect(exact.every((r) => r.matchedBy === 'name')).toBe(true);

    const indiaResult = results.find((r) => r.company.company_number === 'U42931RJ2008PTC175761');
    expect(indiaResult.matchType).toBe('prefix');
    expect(indiaResult.groupKey).toBe('manthan logistics india');
    expect(exact[0].groupKey).toBe('manthan logistics');
  });

  it('returns both Girnar Infra and Girnar Infra (India) when searching without "India"', () => {
    const results = searchCompanies(companies, 'girnar infra');
    const cins = results.map((r) => r.company.company_number);
    expect(cins).toContain('U67470KL2012PTC111371');
    expect(cins).toContain('U18004TN2023PTC141237');
    expect(cins).toContain('U75355DL2019PLC103562');
    expect(results[0].matchType).toBe('exact');
    expect(results[2].matchType).toBe('prefix');
  });

  it('ignores case, punctuation, and legal endings in queries', () => {
    const r1 = searchCompanies(companies, '  girnar   infra (india) pvt. ltd. ');
    expect(r1[0].company.company_number).toBe('U75355DL2019PLC103562');
    expect(r1[0].matchType).toBe('exact');
    expect(r1[0].matchedBy).toBe('name');
  });

  it('ignores "&" vs "and" equivalently', () => {
    const sample = [
      {
        company_number: 'U11111MH2020PTC111111',
        name: 'Asha & Sons Trading Private Limited',
        old_name: '',
        state: 'Maharashtra',
        incorporated: '2020-01-01',
        status: 'Active',
        paid_up_capital_inr: '1000000',
      },
      {
        company_number: 'U22222MH2020PTC222222',
        name: 'Kiran and Co Logistics Limited',
        old_name: '',
        state: 'Maharashtra',
        incorporated: '2020-01-01',
        status: 'Active',
        paid_up_capital_inr: '2000000',
      },
    ];
    const r1 = searchCompanies(sample, 'asha and sons trading');
    expect(r1).toHaveLength(1);
    expect(r1[0].company.company_number).toBe('U11111MH2020PTC111111');
    expect(r1[0].matchType).toBe('exact');

    const r2 = searchCompanies(sample, 'kiran & co logistics ltd');
    expect(r2).toHaveLength(1);
    expect(r2[0].company.company_number).toBe('U22222MH2020PTC222222');
    expect(r2[0].matchType).toBe('exact');
  });
});

describe('partial queries and word order', () => {
  it('supports single non-leading word queries like "logistics"', () => {
    const results = searchCompanies(companies, 'logistics');
    const expected = companies.filter((c) => c.name.toLowerCase().includes('logistics'));
    expect(results.length).toBeGreaterThanOrEqual(expected.length);
    for (const row of expected) {
      expect(results.some((r) => r.company.company_number === row.company_number)).toBe(true);
    }
  });

  it('supports leading prefix queries like "manthan logi"', () => {
    const results = searchCompanies(companies, 'manthan logi');
    expect(results.length).toBeGreaterThanOrEqual(7);
    expect(results[0].matchType).toBe('prefix');
    expect(results[0].matchedBy).toBe('name');
    expect(results.every((r) => r.company.name.toLowerCase().includes('manthan logistics'))).toBe(
      true
    );
  });

  it('supports words in a different order', () => {
    const results = searchCompanies(companies, 'logistics manthan');
    const cins = results.map((r) => r.company.company_number);
    expect(cins).toContain('U16488TG1997PTC100685');
    expect(cins).toContain('U10105KL2018PLC137675');
    expect(cins).toContain('U42931RJ2008PTC175761');
  });
});

describe('typos and missing spaces', () => {
  it('tolerates missing letter', () => {
    const results = searchCompanies(companies, 'manthn logistics');
    expect(results.some((r) => r.company.company_number === 'U41667KA1994PTC104110')).toBe(true);
    expect(results[0].matchType).toBe('fuzzy');
  });

  it('tolerates extra letter', () => {
    const results = searchCompanies(companies, 'maanthaan logistics');
    expect(results.some((r) => r.company.company_number === 'U41667KA1994PTC104110')).toBe(true);
  });

  it('tolerates wrong letter', () => {
    const results = searchCompanies(companies, 'manthaz logistics');
    expect(results.some((r) => r.company.company_number === 'U41667KA1994PTC104110')).toBe(true);
  });

  it('tolerates swapped letters', () => {
    const results = searchCompanies(companies, 'mnahtan lgoistics');
    expect(results.some((r) => r.company.company_number === 'U41667KA1994PTC104110')).toBe(true);
  });

  it('tolerates missing spaces', () => {
    const results = searchCompanies(companies, 'manthanlogistics');
    expect(results.some((r) => r.company.company_number === 'U41667KA1994PTC104110')).toBe(true);
    expect(results.some((r) => r.company.company_number === 'U42931RJ2008PTC175761')).toBe(true);
    expect(results[0].matchType).toBe('exact');
  });

  it('tolerates missing spaces combined with typos', () => {
    const results = searchCompanies(companies, 'bluepeakinfa');
    expect(results.some((r) => r.company.name === 'Bluepeak Infra India Limited')).toBe(true);
  });
});

describe('old_name matching and ranking', () => {
  it('finds a company by old_name and reports matchedBy as "old_name"', () => {
    const results = searchCompanies(companies, 'everline foods');
    const quillon = results.find((r) => r.company.company_number === 'U91543WB1991PTC100411');
    expect(quillon).toBeDefined();
    expect(quillon.matchedBy).toBe('old_name');
    expect(quillon.matchType).toBe('exact');
  });

  it('ranks current name matches above old_name matches at the same level', () => {
    // Harbourly Electricals is current name of U78609RJ2019PTC145210 & U51316GJ2005PLC151786,
    // and old_name of U16488TG1997PTC100685 (Manthan Logistics Private Limited).
    const results = searchCompanies(companies, 'harbourly electricals');
    const exact = results.filter((r) => r.matchType === 'exact');
    const firstOldIdx = exact.findIndex((r) => r.matchedBy === 'old_name');
    const lastCurrentIdx = exact.reduce(
      (acc, r, i) => (r.matchedBy === 'name' ? i : acc),
      -1
    );

    expect(lastCurrentIdx).toBeGreaterThanOrEqual(0);
    expect(firstOldIdx).toBeGreaterThan(lastCurrentIdx);
    expect(exact[firstOldIdx].company.company_number).toBe('U16488TG1997PTC100685');
  });

  it('ranks exact before prefix before fuzzy', () => {
    const results = searchCompanies(companies, 'manthan logistics');
    const order = { exact: 3, prefix: 2, fuzzy: 1 };
    for (let i = 1; i < results.length; i += 1) {
      expect(order[results[i - 1].matchType]).toBeGreaterThanOrEqual(
        order[results[i].matchType]
      );
    }
  });
});

describe('company_number matching', () => {
  it('returns ONLY the matching company for an exact company number (ignoring spaces, dashes, case)', () => {
    const results = searchCompanies(companies, ' u63241-up 2023 ptc 100000 ');
    expect(results).toHaveLength(1);
    expect(results[0].company.company_number).toBe('U63241UP2023PTC100000');
    expect(results[0].matchedBy).toBe('company_number');
    expect(results[0].matchType).toBe('exact');
  });

  it('supports company number with up to 2 wrong characters', () => {
    const results = searchCompanies(companies, 'U63241UP2023PTC100099');
    expect(results[0].company.company_number).toBe('U63241UP2023PTC100000');
    expect(results[0].matchedBy).toBe('company_number');
    expect(results[0].matchType).toBe('fuzzy');
  });

  it('supports company number with 2 missing characters', () => {
    const results = searchCompanies(companies, 'U6324UP2023PTC10000');
    expect(results.some((r) => r.company.company_number === 'U63241UP2023PTC100000')).toBe(true);
    expect(results[0].matchedBy).toBe('company_number');
  });

  it('supports company number with 2 extra characters', () => {
    const results = searchCompanies(companies, 'U63241UP2023PTC10000099');
    expect(results.some((r) => r.company.company_number === 'U63241UP2023PTC100000')).toBe(true);
    expect(results[0].matchedBy).toBe('company_number');
  });

  it('supports company number with swapped characters', () => {
    const results = searchCompanies(companies, 'u63241-up2023-pct-100000');
    expect(results.some((r) => r.company.company_number === 'U63241UP2023PTC100000')).toBe(true);
    expect(results[0].matchedBy).toBe('company_number');
  });

  it('supports partial company number prefix', () => {
    const results = searchCompanies(companies, 'u63241-up-2023');
    expect(results).toHaveLength(1);
    expect(results[0].company.company_number).toBe('U63241UP2023PTC100000');
    expect(results[0].matchType).toBe('prefix');
  });

  it('rejects a company number with more than 2 errors', () => {
    const results = searchCompanies(companies, 'U99999UP2023PTC100000');
    expect(results).toEqual([]);
  });
});

describe('edge cases and nonsense rejection', () => {
  it('returns nothing for empty, whitespace, or punctuation-only input', () => {
    expect(searchCompanies(companies, '')).toEqual([]);
    expect(searchCompanies(companies, '     ')).toEqual([]);
    expect(searchCompanies(companies, '().,-&')).toEqual([]);
  });

  it('returns nothing for legal-words-only queries like "pvt ltd"', () => {
    expect(searchCompanies(companies, 'pvt ltd')).toEqual([]);
    expect(searchCompanies(companies, 'Private Limited')).toEqual([]);
    expect(searchCompanies(companies, 'Pvt. & Ltd.')).toEqual([]);
    expect(searchCompanies(companies, 'and')).toEqual([]);
  });

  it('returns nothing for nonsense queries', () => {
    const nonsense = [
      'zzzzzzzz',
      'xqwkjhg',
      'foobarbaz',
      'asdfgh',
      'qwerty123',
      'notarealcompany',
      'aaaaaaaaaa',
      'manthan zzzzzz',
      'U99999ZZ9999ZZZ999999',
    ];
    for (const q of nonsense) {
      expect(searchCompanies(companies, q)).toEqual([]);
    }
  });

  it('returns nothing safely and quickly for 500-character input', () => {
    const start = performance.now();
    expect(searchCompanies(companies, 'a'.repeat(500))).toEqual([]);
    expect(searchCompanies(companies, 'manthan '.repeat(70))).toEqual([]);
    const elapsed = performance.now() - start;
    expect(elapsed).toBeLessThan(100);
  });

  it('does not match a lone "U" against all 600 company numbers', () => {
    const results = searchCompanies(companies, 'U');
    expect(results.length).toBeLessThan(100);
    expect(results.every((r) => r.matchedBy !== 'company_number')).toBe(true);
  });

  it('does not match "Manthan Logistics" to "Aarohan Logistics" (3 edits apart in the first word)', () => {
    const results = searchCompanies(companies, 'Manthan Logistics');
    const names = results.map((r) => r.company.name);
    expect(names).not.toContain('Aarohan Logistics Private Limited');
    expect(names).not.toContain('Aarohan Logistics India Private Limited');
  });
});
