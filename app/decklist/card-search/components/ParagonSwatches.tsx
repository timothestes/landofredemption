import type { Paragon } from "@/lib/paragons";

/** A Paragon's four brigade requirements as color squares, in card order. A pair splits its square top and bottom. */
export default function ParagonSwatches({
  paragon,
  colorOf,
}: {
  paragon: Paragon;
  colorOf: (brigade: string) => string;
}) {
  return (
    <span className="flex gap-0.5 flex-shrink-0">
      {paragon.requirements.map((req, index) => (
        <span
          key={index}
          className="w-3 h-3 rounded-sm border border-black overflow-hidden flex flex-col"
          title={`${req.min} ${req.brigades.join(" or ")}`}
        >
          {req.brigades.map((brigade) => (
            <span key={brigade} className="flex-1" style={{ backgroundColor: colorOf(brigade) }} />
          ))}
        </span>
      ))}
    </span>
  );
}
