/**
 * Line breaking for a text box, close to how the reader shows it
 * (`white-space: pre-wrap; overflow-wrap: break-word`): hard breaks are kept,
 * lines wrap between words, CJK text wraps between any two characters, and a
 * word too long for the box breaks where it must.
 */

// One CJK character, a run of other non-space characters, or a run of spaces.
const TOKEN = /[⺀-鿿가-힯豈-﫿︰-﹏＀-￯]|[^\s⺀-鿿가-힯豈-﫿︰-﹏＀-￯]+|[^\S\n]+/gu;

// Closing punctuation that should not start a line (kinsoku, the common ones).
const NO_LINE_START = /^[，。、；：？！）」』】》〉,.;:?!)\]}]$/u;

const breakLong = (word: string, maxWidth: number, measure: (s: string) => number) => {
  const pieces: string[] = [];
  let piece = '';
  for (const ch of Array.from(word)) {
    if (piece && measure(piece + ch) > maxWidth) {
      pieces.push(piece);
      piece = ch;
    } else {
      piece += ch;
    }
  }
  if (piece) pieces.push(piece);
  return pieces;
};

const wrapParagraph = (
  paragraph: string,
  maxWidth: number,
  measure: (s: string) => number,
): string[] => {
  const tokens = paragraph.match(TOKEN) ?? [];
  const lines: string[] = [];
  let line = '';
  for (const token of tokens) {
    const candidate = line + token;
    if (!line || measure(candidate) <= maxWidth) {
      if (!line && measure(token) > maxWidth && token.trim()) {
        const pieces = breakLong(token, maxWidth, measure);
        lines.push(...pieces.slice(0, -1));
        line = pieces[pieces.length - 1] ?? '';
      } else {
        line = candidate;
      }
      continue;
    }
    // Spaces at a break hang off the end of the line, as pre-wrap does.
    if (!token.trim()) {
      line = candidate;
      continue;
    }
    // Keep closing punctuation with the character before it.
    if (NO_LINE_START.test(token) && Array.from(line).length > 1) {
      const chars = Array.from(line);
      const last = chars.pop()!;
      lines.push(chars.join(''));
      line = last + token;
      continue;
    }
    lines.push(line);
    if (measure(token) > maxWidth) {
      const pieces = breakLong(token, maxWidth, measure);
      lines.push(...pieces.slice(0, -1));
      line = pieces[pieces.length - 1] ?? '';
    } else {
      line = token;
    }
  }
  lines.push(line);
  return lines.map((l) => l.replace(/[^\S\n]+$/u, ''));
};

/** The lines `text` takes in a box `maxWidth` wide. */
export const wrapText = (
  text: string,
  maxWidth: number,
  measure: (s: string) => number,
): string[] =>
  text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .flatMap((paragraph) => wrapParagraph(paragraph, maxWidth, measure));
