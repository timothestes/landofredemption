/**
 * True when nothing on the card can be negated: its ability ends with a plain
 * "Cannot be negated." That sentence covers every ability before it (REG 11.1,
 * Cannot be Negated), so one with abilities after it, or a condition ("if used
 * by a prophet", "by an evil card"), or on one half of a split card, is false.
 */
export function cannotBeNegated(ability: string): boolean {
  const text = ability
    .replace(/STAR:.*?(?= \/ |\b[A-Z]{2,}:|$)/g, '') // used in the pre-game phase
    .replace(/\s*\/?\s*BOTTOM: Meek\.?\s*$/, '');
  if ((text.match(/\b[A-Z]+:/g) ?? []).length > 1) return false;
  const last = text.split('.').map((s) => s.trim()).filter(Boolean).pop() ?? '';
  return /^((this )?(card|(special )?ability) )?(cannot|can't|may not) be /i.test(last)
    && /\bnegated\b/i.test(last)
    && /\bbe ((negated|interrupted|prevented|redirected|discarded)(, (or )?| or |$))+$/i.test(last);
}
