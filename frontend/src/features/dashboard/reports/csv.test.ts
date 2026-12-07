import { describe, expect, it } from 'vitest';
import { csvCell, toCsv } from './csv';

describe('BPA118 csv', () => {
  it('BPA118_aCellWithACommaAQuoteOrALineBreakIsQuotedAndQuotesAreDoubled', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
    expect(csvCell(12.5)).toBe('12.5');
  });

  it('BPA118_theFileStartsWithAByteOrderMarkAndAnEmptyScopeKeepsItsHeader', () => {
    expect(toCsv(['A', 'B'], [['1', 'x,y']])).toBe('\uFEFFA,B\n1,"x,y"');
    expect(toCsv(['A', 'B'], [])).toBe('\uFEFFA,B');
  });
});
