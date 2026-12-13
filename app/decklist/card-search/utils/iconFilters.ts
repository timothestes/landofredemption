/** How an icon filter joins the next one: the "Match" (Icon Mode) setting. */
export type IconFilterOperator = "AND" | "OR" | "AND NOT";
export type IconFilterWithOp = { icon: string; operator: IconFilterOperator };

/**
 * Picks or unpicks an icon (a type or brigade). A newly picked icon joins with
 * the current mode, so "OR, then Blue, then Red" means Blue or Red, as the
 * mode button says.
 */
export function toggledIconFilters(
  filters: readonly IconFilterWithOp[],
  icon: string,
  mode: IconFilterOperator,
): IconFilterWithOp[] {
  if (filters.some((f) => f.icon === icon)) return filters.filter((f) => f.icon !== icon);
  return [...filters, { icon, operator: mode }];
}
