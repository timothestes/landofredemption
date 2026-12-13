/**
 * "Patriarchs (9), Kings (5), Priests (2) and 2 more sets": which sets a bulk
 * add would touch, biggest first, so a loose filter shows up before it saves.
 */
export function setSummary(cards: { officialSet: string; set: string }[]): string {
  const counts = new Map<string, number>();
  for (const c of cards) {
    const name = c.officialSet || c.set;
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  const sorted = [...counts].sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, 3).map(([name, n]) => `${name} (${n})`).join(", ");
  const rest = sorted.length - 3;
  return rest > 0 ? `${top} and ${rest} more set${rest === 1 ? "" : "s"}` : top;
}
