import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseCsv } from './csv.js';

describe('parseCsv', () => {
  it('parses standard CSV rows', () => {
    const csv = 'company_number,name,state\nU1,Alpha Limited,Delhi\nU2,Beta Pvt Ltd,Kerala\n';
    expect(parseCsv(csv)).toEqual([
      { company_number: 'U1', name: 'Alpha Limited', state: 'Delhi' },
      { company_number: 'U2', name: 'Beta Pvt Ltd', state: 'Kerala' },
    ]);
  });

  it('handles quoted fields containing commas', () => {
    const csv = [
      'company_number,name,old_name,state',
      'U1,"Asha, Patel & Sons Private Limited","Old, Name Pvt Ltd",Maharashtra',
      'U2,"Kiran, Co. Limited",,Gujarat',
    ].join('\n');

    expect(parseCsv(csv)).toEqual([
      {
        company_number: 'U1',
        name: 'Asha, Patel & Sons Private Limited',
        old_name: 'Old, Name Pvt Ltd',
        state: 'Maharashtra',
      },
      {
        company_number: 'U2',
        name: 'Kiran, Co. Limited',
        old_name: '',
        state: 'Gujarat',
      },
    ]);
  });

  it('handles escaped double quotes inside quoted fields', () => {
    const csv = 'name,note\n"Alpha ""Prime"" Ltd","Said ""hello"", world"\n';
    expect(parseCsv(csv)).toEqual([
      { name: 'Alpha "Prime" Ltd', note: 'Said "hello", world' },
    ]);
  });

  it('handles embedded newlines, CRLF line endings, BOM, and blank trailing lines', () => {
    const csv = '\uFEFFid,name\r\n1,"First\nLine"\r\n2,Second\r\n\r\n';
    expect(parseCsv(csv)).toEqual([
      { id: '1', name: 'First\nLine' },
      { id: '2', name: 'Second' },
    ]);
  });

  it('returns an empty array for empty or header-only input', () => {
    expect(parseCsv('')).toEqual([]);
    expect(parseCsv('   \n  ')).toEqual([]);
    expect(parseCsv('a,b,c\n')).toEqual([]);
  });

  it('parses the real public/companies.csv cleanly', () => {
    const csvPath = path.resolve(process.cwd(), 'public', 'companies.csv');
    const raw = fs.readFileSync(csvPath, 'utf8');
    const rows = parseCsv(raw);
    expect(rows).toHaveLength(600);
    expect(Object.keys(rows[0])).toEqual([
      'company_number',
      'name',
      'old_name',
      'state',
      'incorporated',
      'status',
      'paid_up_capital_inr',
    ]);
  });
});
