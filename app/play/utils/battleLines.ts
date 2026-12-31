/** Finds the lines of PreventNextBadge a place on their side of the battle, off the cards. All in screen px. */

export interface Box { x: number; y: number; width: number; height: number }
export interface Line { rows: string[]; x: number; y: number; width: number; height: number }

/** More than two only when a phone leaves no more than a gap between cards. */
const MAX_ROWS = 5;
const GAP = 4;
/** How far a line will go to stay in fewer rows. */
const ROW_COST = 40;

/** `text` in at most `rows` rows, as narrow as they allow. */
export function wrapInto(text: string, rows: number, measure: (text: string) => number): { rows: string[]; width: number } {
  const words = text.split(' ');
  const fill = (width: number) => words.reduce<string[]>((lines, word) => {
    const longer = `${lines.at(-1)} ${word}`;
    return lines.length > 0 && measure(longer) <= width ? [...lines.slice(0, -1), longer] : [...lines, word];
  }, []);
  const widths = words.flatMap((_, i) => words.slice(i).map((_, n) => measure(words.slice(i, i + n + 1).join(' ')))).sort((a, b) => a - b);
  const widest = Math.max(...words.map(measure));
  const lines = fill(widths.find((w) => w >= widest && fill(w).length <= rows)!);
  return { rows: lines, width: Math.max(...lines.map(measure)) };
}

const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

/**
 * One after the other, as close to the top outer corner of `area` as the cards
 * (`taken`) leave room; where there is no room, over as little as possible.
 */
export function placeLines(
  texts: string[],
  area: Box,
  taken: readonly Box[],
  toLeft: boolean,
  size: { measure: (text: string) => number; /** Around the text: icon, padding and border. */ extra: number; rowHeight: number; padding: number },
): Line[] {
  const boxes = [...taken];
  return texts.map((text) => {
    let best: Line | null = null;
    let least = Infinity;
    for (let n = 1; n <= MAX_ROWS; n++) {
      const { rows, width: textWidth } = wrapInto(text, n, size.measure);
      if (rows.length < n) break;
      const width = Math.ceil(textWidth) + size.extra;
      const height = rows.length * size.rowHeight + size.padding;
      const corner = toLeft ? area.x : area.x + area.width - width;
      const xs = [corner, ...boxes.flatMap((b) => [b.x - width - GAP, b.x + b.width + GAP])].filter((x) => x >= area.x && x + width <= area.x + area.width);
      const ys = [area.y, area.y + area.height - height, ...boxes.flatMap((b) => [b.y - height - GAP, b.y + b.height + GAP])].filter((y) => y >= area.y && y + height <= area.y + area.height);
      for (const x of xs.length > 0 ? xs : [corner]) {
        for (const y of ys.length > 0 ? ys : [area.y]) {
          const box = { x, y, width, height };
          const cost = boxes.reduce((sum, b) => sum + overlap(box, b), 0) * 1000 + Math.abs(x - corner) + y - area.y + (n - 1) * ROW_COST;
          if (cost < least) [best, least] = [{ rows, ...box }, cost];
        }
      }
    }
    boxes.push(best!);
    return best!;
  });
}
