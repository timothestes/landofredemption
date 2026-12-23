export declare function applyFoilCards<T extends { name: string; set: string; hasFoil?: boolean }>(
  cards: T[],
  data: { cards?: string[] } | null,
): { applied: number; errors: string[] };
