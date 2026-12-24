/** The star of Bethlehem: four long points, the lowest longest, and four short ones between. Its middle is 4/9 of the way down. */
export default function StarGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="-30 -40 60 90" fill="currentColor" aria-hidden className={className}>
      <path d="M 0 -40 C 1.6 -11 5 -5 29 0 C 5 5 1.6 12 0 50 C -1.6 12 -5 5 -29 0 C -5 -5 -1.6 -11 0 -40 Z" />
      <path d="M 14 -14 Q 5 0 14 14 Q 0 5 -14 14 Q -5 0 -14 -14 Q 0 -5 14 -14 Z" />
    </svg>
  );
}
