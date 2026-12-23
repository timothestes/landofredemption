export declare function applyFoilCards<T extends { name: string; set: string; hasFoil?: boolean; foilOnly?: boolean }>(
  cards: T[],
  data: { cards?: string[]; foilOnly?: string[] } | null,
): { applied: number; errors: string[] };
