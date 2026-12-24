/** The star of Bethlehem, its middle at 0,0: four long points, the lowest longest, and four short ones between. */
export const STAR_PATHS = [
  "M 0 -40 C 1.6 -11 5 -5 29 0 C 5 5 1.6 12 0 50 C -1.6 12 -5 5 -29 0 C -5 -5 -1.6 -11 0 -40 Z",
  "M 14 -14 Q 5 0 14 14 Q 0 5 -14 14 Q -5 0 -14 -14 Q 0 -5 14 -14 Z",
];
/** From its top point to its bottom one, and down to its middle. */
export const STAR_HEIGHT = 90;
export const STAR_MIDDLE = 40;

/** The width of its edge, where it has one. */
export const STAR_EDGE = 5;

/** Takes the text colour, and an edge in the svg's own `stroke`, if that is set. */
export default function StarGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="-30 -40 60 90" fill="currentColor" aria-hidden className={className}>
      {STAR_PATHS.map((d) => (
        <path key={d} d={d} strokeWidth={STAR_EDGE} strokeLinejoin="round" />
      ))}
      {/* Again with no edge, over the lines where the two shapes cross. */}
      {STAR_PATHS.map((d) => (
        <path key={`${d} fill`} d={d} stroke="none" />
      ))}
    </svg>
  );
}
