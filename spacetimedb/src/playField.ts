// Pure play-field zone helpers. No SpacetimeDB runtime imports so this can be
// unit tested in isolation (see __tests__/playField.test.ts) and shared by the
// reducer write paths in index.ts.

// The three zones where a card is "in play" on the field. Everything else
// (deck, hand, discard, reserve, banish, soul-deck, land-of-redemption) is
// off-field — the card has left play.
export const ON_FIELD_ZONES = ['territory', 'land-of-bondage', 'battle'] as const;

export function isOnFieldZone(zone: string): boolean {
  return (ON_FIELD_ZONES as readonly string[]).includes(zone);
}

// True only when a card moves from an on-field zone to an off-field zone, i.e.
// it genuinely leaves the play field. Relocations between on-field zones — most
// importantly the battle-zone round trip (territory -> battle -> territory) —
// are NOT leaving play, so lasting in-play characteristics must survive them.
export function isLeavingPlayField(fromZone: string, toZone: string): boolean {
  return isOnFieldZone(fromZone) && !isOnFieldZone(toZone);
}

// True when a card's move sends what is on it to the discard pile: the card
// leaves the table (discarded, banished, rescued, back to a hand, deck or
// Reserve), or is captured to a Land of Bondage.
export function moveDiscardsWhatIsOnIt(fromZone: string, toZone: string): boolean {
  if (!isOnFieldZone(fromZone)) return false;
  return !isOnFieldZone(toZone) || (toZone === 'land-of-bondage' && fromZone !== 'land-of-bondage');
}

// A Site is attached to the Lost Soul in it, but it is not "on" the soul: it
// stays when the soul leaves.
export function isSiteType(cardType: string): boolean {
  return /site|city/i.test(cardType ?? '');
}

// The cards that go to the discard pile with `hostIds`: what is on them (a
// weapon, placed Enhancements, the Artifacts a holder holds) and whatever is on
// those. Never one of `hostIds` itself, which is already going somewhere, and
// never a Site. `read` says where a card's id, host and type are, because the
// server and the solo table name them differently.
export function cardsDiscardedWith<Id, T>(
  cards: readonly T[],
  hostIds: ReadonlySet<Id>,
  read: (card: T) => { id: Id; hostId: Id | undefined; cardType: string },
): T[] {
  const gone = new Set(hostIds);
  const discarded: T[] = [];
  for (let found = true; found; ) {
    found = false;
    for (const card of cards) {
      const { id, hostId, cardType } = read(card);
      if (hostId === undefined || gone.has(id) || !gone.has(hostId) || isSiteType(cardType)) continue;
      gone.add(id);
      discarded.push(card);
      found = true;
    }
  }
  return discarded;
}

// The cards whose equip link must be cleared when `leavingIds` leave play. A
// card off the field can't carry or wear an accessory, so both directions go:
// each leaving card's own link, and the link of every card attached to a
// leaving card. Without this a Site left in a Land of Bondage keeps pointing at
// a soul in the deck — the client only draws an attached card beside its host,
// so it vanishes, then reappears when the soul is searched back out.
export function equipLinksToClear<T extends { id: bigint; equippedToInstanceId: bigint }>(
  cards: readonly T[],
  leavingIds: ReadonlySet<bigint>,
): T[] {
  return cards.filter(
    (c) =>
      c.equippedToInstanceId !== 0n &&
      (leavingIds.has(c.id) || leavingIds.has(c.equippedToInstanceId)),
  );
}
