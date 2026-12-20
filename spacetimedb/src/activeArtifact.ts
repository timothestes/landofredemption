// A card that says "Convert this card to an Artifact" (Beast's Mark, Covenant
// of Time) is played face up and stays in play as an Artifact. Arriving face
// up in its owner's Territory, it is the active Artifact, and only one
// Artifact is active at a time (REG), so the one that was active there goes
// face down. Organize then lays it in the Artifact pile under the new one.

export interface TableCard {
  id: bigint;
  zone: string;
  ownerId: bigint;
  cardType: string;
  specialAbility: string;
  isFlipped: boolean;
  equippedToInstanceId: bigint;
}

export function convertsToArtifact(specialAbility: string): boolean {
  return /convert this card to an artifact/i.test(specialAbility ?? '');
}

/** Every other face-up Artifact in the pile of `card`'s owner's Territory: one
 *  standing on its own, not one on a temple or a character. A Covenant or a
 *  Curse is not an Artifact unless it converted into one. */
export function artifactsItTurnsDown<T extends TableCard>(card: T, table: T[]): T[] {
  return table.filter(
    (c) =>
      c.id !== card.id &&
      c.zone === 'territory' &&
      c.ownerId === card.ownerId &&
      !c.isFlipped &&
      c.equippedToInstanceId === 0n &&
      (/artifact/i.test(c.cardType) || convertsToArtifact(c.specialAbility)),
  );
}
