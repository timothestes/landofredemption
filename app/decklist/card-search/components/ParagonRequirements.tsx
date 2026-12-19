"use client";

import { getParagonByName } from "@/lib/paragons";
import { ParagonBrigadeStats } from "../utils/deckValidation";

interface ParagonRequirementsProps {
  paragonName: string;
  stats?: ParagonBrigadeStats;
}

export default function ParagonRequirements({ paragonName, stats }: ParagonRequirementsProps) {
  const paragon = getParagonByName(paragonName);

  if (!paragon) return null;

  const dominants = stats?.dominants || 0;
  const tiles = [
    ...paragon.requirements.map((req, index) => {
      const count = stats?.counts[index] || 0;
      return {
        label: req.brigades.join(" or "),
        count,
        goal: req.min,
        isMet: count >= req.min,
        description: `At least ${req.min} ${req.brigades.join(" or ")} cards, Reserve included`,
      };
    }),
    {
      label: "Doms",
      count: dominants,
      goal: 7,
      isMet: dominants <= 7,
      description: "Maximum 7 Dominants allowed in Paragon format",
    },
  ];

  return (
    <div className="md:mt-3 p-2 md:p-3 bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-700 rounded-lg">
      {/* Title - hidden on mobile (shown inline next to paragon image instead) */}
      <div className="hidden md:flex items-center gap-2 mb-2">
        <span className="text-sm font-semibold text-purple-900 dark:text-purple-100">
          {paragon.name} Requirements
        </span>
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(50px,1fr))] gap-1.5">
        {tiles.map((tile, index) => (
          <div
            key={index}
            className="group relative"
            title={tile.description}
          >
            <div
              className={`h-full flex flex-col text-center px-0.5 py-1.5 rounded border transition-all ${
                tile.isMet
                  ? 'bg-green-100 dark:bg-green-900/30 border-green-500 dark:border-green-600'
                  : 'bg-red-100 dark:bg-red-900/30 border-red-500 dark:border-red-600'
              }`}
            >
              {/* Wraps rather than truncates, so both brigades of a pair can be read in a narrow panel. */}
              <div className="flex-1 flex items-center justify-center text-[10px] md:text-[11px] leading-tight font-medium text-foreground">
                {tile.label}
              </div>
              <div className={`text-sm md:text-base font-bold ${
                tile.isMet
                  ? 'text-green-700 dark:text-green-300'
                  : 'text-red-700 dark:text-red-300'
              }`}>
                {tile.count}/{tile.goal}
              </div>
            </div>

            {/* Tooltip on hover */}
            <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-3 py-2 bg-foreground text-background text-xs rounded shadow-lg opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-10 whitespace-nowrap">
              {tile.description}
              <div className="absolute top-full left-1/2 transform -translate-x-1/2 border-4 border-transparent border-t-foreground"></div>
            </div>
          </div>
        ))}
      </div>

      {/* Note - hidden on mobile (shown inline next to paragon image instead) */}
      <div className="hidden md:block mt-2 text-xs text-purple-700 dark:text-purple-300">
        <strong>Note:</strong> No Lost Souls. 40 Card Main deck. 10 Card Reserve. Maximum 7 Dominants.
      </div>
    </div>
  );
}
