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

  it('BPA118_aTextCellThatStartsLikeAFormulaIsMadePlainText', () => {
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell('@x')).toBe("'@x");
    expect(csvCell('-5 h')).toBe("'-5 h");
    expect(csvCell(-5)).toBe('-5'); // a number is not text
    expect(csvCell('-60')).toBe('-60'); // nor is a figure written as a string
    expect(csvCell('a\rb')).toBe('"a\rb"');
  });

  it('BPA118_theFileStartsWithAByteOrderMarkAndAnEmptyScopeKeepsItsHeader', () => {
    expect(toCsv(['A', 'B'], [['1', 'x,y']])).toBe('﻿A,B\n1,"x,y"');
    expect(toCsv(['A', 'B'], [])).toBe('﻿A,B');
  });
});
