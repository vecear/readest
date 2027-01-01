// A Chinese character takes nine characters once percent-encoded, and Windows
// limits how long a URL it opens may be, so a long selection is cut here.
export const WEB_SEARCH_MAX_QUERY_CHARS = 200;

/** The Google search URL for `text`, or null when it holds nothing to search for. */
export const buildWebSearchUrl = (text: string): string | null => {
  const query = text.replace(/\s+/g, ' ').trim();
  if (!query) return null;
  // By code point, so the cut never splits a surrogate pair.
  const capped = Array.from(query).slice(0, WEB_SEARCH_MAX_QUERY_CHARS).join('');
  return `https://www.google.com/search?q=${encodeURIComponent(capped)}`;
};
