/**
 * Star-card detection.
 *
 * Every star card in the pool leads its special ability with `(Star)` or
 * `STAR:` (one promo prints `*:`) — 245 cards, verified against the generated card data. The regex is
 * anchored so the words "start"/"starts"/"Aristarchus" can never match.
 *
 * Always test against a card row's OWN `specialAbility` text, never against
 * `findCard(cardName)`: Forge cards are absent from the public card index, so
 * a lookup-based gate silently reads false for them.
 *
 * Mirrored server-side in `spacetimedb/src/index.ts` (isStarAbilityText) —
 * keep the two in sync.
 */
export const STAR_ABILITY_RE = /^\s*(\(star\)|star:|\*:)/i;

export function isStarAbilityText(specialAbility: string | null | undefined): boolean {
  return STAR_ABILITY_RE.test(specialAbility ?? '');
}

/** The star's own sentence, without the marker and what the card does in play: "Topdeck a N.T. * card from deck." */
export function starText(specialAbility: string): string {
  return specialAbility
    .replace(STAR_ABILITY_RE, '')
    .split(/\/\s*[A-Z]+:|\b(?:[A-Z]{1,5}|GE\/EE):|\((?:Hero|Artifact|Fortress|Site|[A-Z]{1,3}(?:\/[A-Z]{1,3})?)\)/)[0]
    .trim();
}

export type StarPile = 'deck' | 'reserve' | 'discard';

/** The player's own piles a star takes a card from: "Topdeck a Covenant from Reserve", "Resurrect a Hero". */
export function starPiles(text: string): StarPile[] {
  if (/^Resurrect /.test(text)) return ['discard'];
  const from = /\bfrom ((?:deck|Reserve|discard pile)(?: or (?:deck|Reserve|discard pile))*)/.exec(text)?.[1] ?? '';
  return (['deck', 'reserve', 'discard'] as const).filter((pile) => from.toLowerCase().includes(pile));
}

/** Star of Bethlehem: "good * abilities". A card that is good and evil at once (GE/EE) is good too. */
export function hasGoodStar(card: { specialAbility: string; alignment: string; type: string }): boolean {
  return isStarAbilityText(card.specialAbility) && (/good/i.test(card.alignment) || /\b(GE|Hero)\b/.test(card.type));
}

/** Star of Bethlehem: "X = # of your nativity Heroes (limit 6)", counted among your cards. */
export function nativityHeroes(cards: readonly { zone: string; type: string; identifier: string; isFlipped: boolean }[]): number {
  const count = cards.filter((c) => (c.zone === 'territory' || c.zone === 'battle') && !c.isFlipped
    && /\bHero\b/.test(c.type) && /\bnativity\b/i.test(c.identifier)).length;
  return Math.min(6, count);
}

/** Star of Bethlehem: "Limit twice per game", counted for each player. A rematch goes on in the same log. */
export function starActivations(log: readonly { actionType: string; playerId: bigint }[], playerId: bigint | undefined): number {
  return log.slice(log.findLastIndex((a) => a.actionType === 'GAME_STARTED') + 1)
    .filter((a) => a.actionType === 'ACTIVATE_STARS' && a.playerId === playerId).length;
}
