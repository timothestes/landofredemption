// Pure rules for Artifacts that are active on another card instead of on the
// Artifact pile (a temple Artifact on The Tabernacle, Covenants on Book of the
// Covenant, King's Signet Ring on a king). No SpacetimeDB runtime imports: the
// server's attach_card and both canvases use this one copy.
//
// The table does not referee which Artifact belongs where, only which cards can
// have one at all and how many.

export interface AttachRuleCard {
  cardName: string;
  cardType: string;
  identifier: string;
}

/** Artifacts, Covenants and Curses: the cards that live in the Artifact pile. */
export function isArtifactKind(cardType: string): boolean {
  return /artifact|covenant|curse/i.test(cardType ?? '');
}

function isCharacter(cardType: string): boolean {
  return /hero|evil character/i.test(cardType ?? '');
}

/** Lower case with straight apostrophes; the card data has both kinds. */
function normalize(text: string): string {
  return (text ?? '').replace(/[‘’]/g, "'").toLowerCase();
}

/** A card's name without its printing: "Solomon's Temple (Pa)" → "solomon's temple". */
function title(cardName: string): string {
  return normalize(cardName).replace(/\s*[[(].*$/, '').trim();
}

/** What a "Holds …" phrase names when it means an Artifact, not a character or
 *  an Enhancement. Some name the one Artifact they hold. */
const HELD_ARTIFACT =
  /artifact|covenant|curse|idol|unholy writ|thirty pieces|altar of dagon|the manger|the cross|burial shroud|water jar/;

/** Holders with a printing whose identifier line doesn't say so. */
const HOLDERS_BY_TITLE: Record<string, number> = {
  'book of the covenant': 2,
  "solomon's temple": 1,
  'simon of cyrene': 1,
};

/** Artifacts that go on a character, but say so outside the identifier line. */
const GOES_ON_A_CHARACTER_BY_TITLE = new Set(['priestly breastplate']);

/** Covenants that are also weapons: a Warrior carries one the way they carry a
 *  sword, but on a Book of the Covenant it is a Covenant like any other. */
const ALSO_A_WEAPON_BY_TITLE = new Set(['i am refuge']);

/** True when `card` is on `host` as an active Artifact, not as a weapon. */
export function attachesAsArtifact(
  card: Pick<AttachRuleCard, 'cardName' | 'cardType'>,
  host: Pick<AttachRuleCard, 'cardType'>,
): boolean {
  if (!isArtifactKind(card.cardType)) return false;
  return !(ALSO_A_WEAPON_BY_TITLE.has(title(card.cardName)) && isCharacter(host.cardType));
}

/** How many Artifacts this card says it can have on it. 0 for most cards. */
function heldLimit(host: AttachRuleCard): number {
  const byTitle = HOLDERS_BY_TITLE[title(host.cardName)];
  if (byTitle !== undefined) return byTitle;
  for (const phrase of normalize(host.identifier).split(',')) {
    const holds = /\bholds?\b/.test(phrase) && HELD_ARTIFACT.test(phrase);
    if (!holds && !/\bmay activate\b/.test(phrase)) continue;
    if (/\bany (#|number)/.test(phrase)) return Infinity;
    const upTo = phrase.match(/\bup to (\d+)/);
    return upTo ? Number(upTo[1]) : 1;
  }
  return 0;
}

/** True when the Artifact itself says it can go on `host`. "Your king of Judah"
 *  or "a meek red Hero" is left to the players: any character will do. */
function saysItGoesOn(artifact: AttachRuleCard, host: AttachRuleCard): boolean {
  if (GOES_ON_A_CHARACTER_BY_TITLE.has(title(artifact.cardName))) return isCharacter(host.cardType);
  const target = normalize(artifact.identifier).match(/\bmay be activated on ([^,\]]+)/)?.[1];
  if (!target) return false;
  const hostTitle = title(host.cardName);
  return isCharacter(host.cardType) || (hostTitle !== '' && target.includes(hostTitle));
}

/** How many Artifacts `host` can have on it, counting `artifact`. 0 means
 *  `artifact` can't go there. */
export function artifactLimit(host: AttachRuleCard, artifact: AttachRuleCard): number {
  if (!isArtifactKind(artifact.cardType)) return 0;
  return heldLimit(host) || (saysItGoesOn(artifact, host) ? 1 : 0);
}

/** Where a card that was attached `steps` deep behind `host` sits once it comes
 *  off: about where it was peeking out, up and to the left. Positions are stored
 *  as fractions of the zone and the server doesn't know the card size, so this is
 *  a close guess, not the exact spot. */
export function peekPosition(
  host: { posX: string; posY: string },
  steps: number,
): { posX: string; posY: string } {
  const shift = (pos: string, by: number) => (pos === '' ? '' : String(Math.max(0, parseFloat(pos) - by * steps)));
  return { posX: shift(host.posX, 0.015), posY: shift(host.posY, 0.06) };
}
