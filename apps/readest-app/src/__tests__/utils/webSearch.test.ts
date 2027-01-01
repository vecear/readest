// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { WEB_SEARCH_MAX_QUERY_CHARS, buildWebSearchUrl } from '@/utils/webSearch';

const PREFIX = 'https://www.google.com/search?q=';
const queryOf = (url: string | null) => new URL(url!).searchParams.get('q');

describe('buildWebSearchUrl', () => {
  it('searches Google for the text', () => {
    expect(buildWebSearchUrl('serendipity')).toBe(`${PREFIX}serendipity`);
  });

  it('escapes characters that mean something in a URL', () => {
    const url = buildWebSearchUrl('a&b=c #d? 100%+1');
    expect(url).toBe(`${PREFIX}a%26b%3Dc%20%23d%3F%20100%25%2B1`);
    expect(queryOf(url)).toBe('a&b=c #d? 100%+1');
  });

  it('collapses whitespace, line breaks included, and trims', () => {
    expect(queryOf(buildWebSearchUrl('  one \r\n two\t\u3000three\u00a0 \n'))).toBe(
      'one two three',
    );
  });

  it.each(['', ' ', ' \n\t\u3000 '])('has nothing to search for in %j', (text) => {
    expect(buildWebSearchUrl(text)).toBeNull();
  });

  it('percent-encodes Chinese as UTF-8', () => {
    expect(buildWebSearchUrl('中文')).toBe(`${PREFIX}%E4%B8%AD%E6%96%87`);
  });

  it('keeps a query of exactly the limit and cuts a longer one', () => {
    expect(WEB_SEARCH_MAX_QUERY_CHARS).toBe(200);
    expect(queryOf(buildWebSearchUrl('字'.repeat(200)))).toBe('字'.repeat(200));
    expect(queryOf(buildWebSearchUrl('字'.repeat(201)))).toBe('字'.repeat(200));
  });

  it('cuts by code point, so an emoji on the limit stays whole', () => {
    // By UTF-16 unit the cut at 200 would split the first emoji, and
    // encodeURIComponent throws on the lone surrogate left behind.
    const text = `${'a'.repeat(199)}😀😀`;
    expect(queryOf(buildWebSearchUrl(text))).toBe(`${'a'.repeat(199)}😀`);
  });
});
