// @vitest-environment node
import { describe, it, expect } from 'vitest';

import { wrapText } from '@/services/pdfExport/wrap';

// Every character is 1 unit wide.
const measure = (s: string) => Array.from(s).length;

describe('wrapText', () => {
  it('keeps hard line breaks, including empty lines', () => {
    expect(wrapText('甲\n\n乙', 10, measure)).toEqual(['甲', '', '乙']);
  });

  it('wraps CJK text between any two characters', () => {
    expect(wrapText('肺炎鏈球菌感染', 3, measure)).toEqual(['肺炎鏈', '球菌感', '染']);
  });

  it('wraps Latin text between words and breaks an overlong word', () => {
    expect(wrapText('give abx now', 8, measure)).toEqual(['give abx', 'now']);
    expect(wrapText('ceftriaxone', 4, measure)).toEqual(['ceft', 'riax', 'one']);
  });

  it('keeps closing punctuation off the start of a line', () => {
    expect(wrapText('一二三，四', 3, measure)).toEqual(['一二', '三，四']);
  });

  it('mixes CJK and Latin', () => {
    expect(wrapText('給 CRP 追蹤', 5, measure)).toEqual(['給 CRP', '追蹤']);
  });
});
