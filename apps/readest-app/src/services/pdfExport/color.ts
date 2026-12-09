/** An RGB color with each channel in 0..1, as PDF operators take it. */
export type Rgb = [number, number, number];

const BLACK: Rgb = [0, 0, 0];

const NAMED: Record<string, string> = {
  black: '#000000',
  white: '#ffffff',
  red: '#ff0000',
  green: '#008000',
  blue: '#0000ff',
  yellow: '#ffff00',
  orange: '#ffa500',
  purple: '#800080',
  gray: '#808080',
  grey: '#808080',
};

const round = (value: number) => Math.round(value * 1000) / 1000;

/**
 * A CSS color (`#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb()`/`rgba()` or a few
 * names) as PDF RGB. Anything else reads as black rather than failing the
 * export over one odd color.
 */
export const parseColor = (input: string | undefined | null): Rgb => {
  const value = (input ?? '').trim().toLowerCase();
  const hex = NAMED[value] ?? value;
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])([0-9a-f])?$/.exec(hex);
  if (short) {
    return [short[1]!, short[2]!, short[3]!].map((c) => round(parseInt(c + c, 16) / 255)) as Rgb;
  }
  const long = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})?$/.exec(hex);
  if (long) {
    return [long[1]!, long[2]!, long[3]!].map((c) => round(parseInt(c, 16) / 255)) as Rgb;
  }
  const fn = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(value);
  if (fn) {
    return [fn[1]!, fn[2]!, fn[3]!].map((c) =>
      round(Math.min(255, Math.max(0, parseFloat(c))) / 255),
    ) as Rgb;
  }
  return BLACK;
};

/** The color as `#rrggbb`, for canvas and /DS. */
export const toHex = ([r, g, b]: Rgb): string =>
  `#${[r, g, b]
    .map((c) =>
      Math.round(c * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
