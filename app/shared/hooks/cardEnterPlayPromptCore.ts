const PLAY_ZONES: ReadonlySet<string> = new Set([
  'territory',
  'land-of-bondage',
  'land-of-redemption',
]);

// Any of these → a play zone fires the prompt. Excludes paragon and soul-deck
// (different lifecycle) and the play zones themselves (cross-play moves don't
// re-prompt since the choice would already have been made). Also excludes
// deck: cards that land in play straight from the deck (top-deck toss
// effects, reveals) aren't a deliberate play — interrupting with the
// Choose Good/Evil dialog there is just noise (Three Woes feedback).
const PROMPT_SOURCE_ZONES: ReadonlySet<string> = new Set([
  'hand',
  'reserve',
  'discard',
  'banish',
]);

export interface CardForPrompt {
  instanceId: string;
  cardName: string;
  zone: string;
}

export function isInPlay(zone: string): boolean {
  return PLAY_ZONES.has(zone);
}

/**
 * The card that just entered play on its own, if any. A group move (several
 * cards entering play in one update) returns nothing, so no card in it prompts.
 */
export function cardEnteringAlone(
  prevZones: ReadonlyMap<string, string>,
  cards: CardForPrompt[],
): CardForPrompt | undefined {
  const entering = cards.filter(
    c => PROMPT_SOURCE_ZONES.has(prevZones.get(c.instanceId) ?? '') && isInPlay(c.zone),
  );
  return entering.length === 1 ? entering[0] : undefined;
}
