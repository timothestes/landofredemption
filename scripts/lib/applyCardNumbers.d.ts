type Row = Record<string, string>;
export declare function applyCardNumbers<T extends Row>(
  cards: T[],
  data: { numbers?: Record<string, string> } | null,
): { applied: number; errors: string[] };
