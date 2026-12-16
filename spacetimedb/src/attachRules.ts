// Pure rules for Artifacts that are active on another card instead of on the
// Artifact pile (a temple Artifact on The Tabernacle, Covenants on Book of the
// Covenant, King's Signet Ring on a king). No SpacetimeDB runtime imports: the
// server's attach_card and both canvases use this one copy.
//
// A holder takes only what its card says it holds: Herod's Temple a Herod's
// Temple Artifact, Book of the Covenant a Covenant, Jericho a black Curse.

export interface AttachRuleCard {
  cardName: string;
  cardType: string;
  identifier: string;
  brigade: string;
  reference: string;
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

/** What a holder holds, for titles with a printing that doesn't say so on its
 *  identifier line. */
const HOLDS_BY_TITLE: Record<string, string> = {
  'book of the covenant': 'holds up to 2 covenants',
  "solomon's temple": "holds a solomon's temple artifact",
  'simon of cyrene': 'holds cross beams of the cross',
};

type Temple = 'tabernacle' | 'solomon' | 'zerubbabel' | 'herod' | 'heavenly';

/** The ORDIR's lists (v7.1), by temple. Printed labels are patchy: older
 *  printings have none, and almost none name Zerubbabel's Temple. Solomon's is
 *  the "Temple Artifact" list: "All Temple Artifacts are Solomon's Temple
 *  Artifacts." A card newer than the lists goes by its own label. */
const TEMPLE_ARTIFACTS: Record<Temple, readonly string[]> = {
  tabernacle: [
    "aaron's staff", 'altar of burnt offering', 'altar of incense', 'ark of the covenant', 'book of the covenant',
    'book of the law', 'holy of holies', 'lampstand of the sanctuary', 'pot of manna', 'table of showbread',
    'tables of the law', 'temple veil', 'the bronze laver', 'the golden lampstand',
  ],
  solomon: [
    "aaron's staff", 'altar of burnt offering', 'altar of incense', 'ark of the covenant', 'book of the covenant',
    'book of the law', 'golden cherubim', 'holy of holies', 'lampstand of the sanctuary', 'pot of manna',
    'table of showbread', 'tables of the law', 'temple veil', 'the bronze laver', 'the golden lampstand',
    'windows of narrow light',
  ],
  zerubbabel: [
    'altar of burnt offering', 'altar of incense', 'book of the covenant', 'book of the law', 'golden cherubim',
    'holy of holies', 'lampstand of the sanctuary', 'table of showbread', 'temple veil', 'the bronze laver',
    'windows of narrow light',
  ],
  herod: [
    'altar of burnt offering', 'altar of incense', 'golden cherubim', 'holy of holies', 'lampstand of the sanctuary',
    'table of showbread', 'temple veil', 'the bronze laver', 'the golden lampstand', 'windows of narrow light',
  ],
  heavenly: [
    'ark of the covenant', 'golden censer', 'seven lamps of fire', 'the book of life', 'the golden altar',
    'the great white throne', 'the sea of glass',
  ],
};

/** A temple as the cards name it. Plain "Temple" is any Temple Artifact, which
 *  is the same list as Solomon's. */
const TEMPLE_NAME = /(tabernacle|heavenly temple|herod's temple|zerubbabel's temple|solomon's temple|temple)/;

function templeNamed(name: string): Temple {
  if (name === 'tabernacle') return 'tabernacle';
  return (['heavenly', 'herod', 'zerubbabel'] as const).find((t) => name.startsWith(t)) ?? 'solomon';
}

const TEMPLE_LABEL = new RegExp(`^${TEMPLE_NAME.source}( artifact| item)?$`);

function isTempleArtifact(artifact: AttachRuleCard, temple: Temple): boolean {
  if (TEMPLE_ARTIFACTS[temple].includes(title(artifact.cardName))) return true;
  const labels = normalize(artifact.identifier).split(/[,[\]]/).flatMap((label) => {
    const name = label.trim().match(TEMPLE_LABEL)?.[1];
    return name ? [templeNamed(name)] : [];
  });
  // Every earthly temple's Artifacts are Temple Artifacts as well.
  return labels.includes(temple) || (temple === 'solomon' && labels.some((t) => t !== 'heavenly'));
}

/** Idols with a printing that isn't labelled as one (ORDIR v7.1, "Idol"). */
const IDOLS_BY_TITLE = new Set(['altar of dagon', 'asherah pole', 'golden calf', 'household idols']);

const BRIGADE = /(pale green|black|blue|brown|clay|crimson|gold|gray|green|orange|purple|red|silver|teal|white) (?:covenant|curse)/;

/** True when `wanted`, one thing a holder says it holds ("a single-brigade gold
 *  curse", "a herod's temple artifact", "unholy writ"), covers `artifact`. */
function covers(wanted: string, artifact: AttachRuleCard): boolean {
  const name = title(artifact.cardName);
  // "one temple artifact, except ark of the covenant and tables of the law"
  const [what, except = ''] = wanted.split(/\bexcept\b/);
  if (name !== '' && except.includes(name)) return false;

  const temple = what.match(new RegExp(`${TEMPLE_NAME.source} artifact`))?.[1];
  if (temple) return isTempleArtifact(artifact, templeNamed(temple));
  if (/\bidol\b/.test(what)) return /\bidol\b/.test(normalize(artifact.identifier)) || IDOLS_BY_TITLE.has(name);

  const kind = what.match(/\b(covenant|curse)s?\b/)?.[1];
  const chapter = what.match(/\bgenesis \d+/)?.[0];
  if (kind || chapter) {
    if (kind && !normalize(artifact.cardType).includes(kind)) return false;
    if (chapter && !normalize(artifact.reference).startsWith(`${chapter}:`)) return false;
    const brigades = normalize(artifact.brigade).split('/');
    if (/\bsingle-brigade\b/.test(what) && (brigades.length > 1 || brigades[0] === 'multi')) return false;
    const brigade = what.match(BRIGADE)?.[1];
    return !brigade || brigades.includes(brigade) || brigades.includes('multi');
  }
  // The one card it names: "holds one active unholy writ", "may activate stalks
  // of flax on rahab", or just "unholy writ" after an "or".
  const named = what.replace(/^.*\b(?:holds?|may activate)\b/, '').replace(/^ (?:one|\d+)?(?: ?active)? ?/, '').trim();
  return name !== '' && (named === name || named.startsWith(`${name} `));
}

/** The "Holds …" and "May activate … here" parts of a card, one by one. */
function holdPhrases(host: AttachRuleCard): string[] {
  const text = HOLDS_BY_TITLE[title(host.cardName)] ?? normalize(host.identifier);
  return text.split(/,(?! except)|[[\]]/).filter((phrase) => /\bholds?\b|\bmay activate\b/.test(phrase));
}

function countIn(phrase: string): number {
  if (/\bany (#|number)/.test(phrase)) return Infinity;
  const upTo = phrase.match(/\bup to (\d+)/);
  return upTo ? Number(upTo[1]) : 1;
}

/** How many cards this card says it holds, whatever they are. The server counts
 *  by this alone: a Forge card's details are blank there. */
export function holdCount(host: AttachRuleCard): number {
  return Math.max(0, ...holdPhrases(host).map(countIn));
}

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

/** True when the Artifact itself says it can go on `host`. A name has to be in
 *  the title ("David", "Noah's Ark"). A description, such as "your king of
 *  Judah" or "a meek red Hero", is left to the players: any character will do. */
function saysItGoesOn(artifact: AttachRuleCard, host: AttachRuleCard): boolean {
  if (GOES_ON_A_CHARACTER_BY_TITLE.has(title(artifact.cardName))) return isCharacter(host.cardType);
  const target = normalize(artifact.identifier).match(/\bmay be activated on ([^,\]]+)/)?.[1];
  if (!target) return false;
  if (/^(a|an|your) /.test(target)) return isCharacter(host.cardType);
  // The whole name: not Moses' Parents, not Simon the Magician for The Magi.
  return new RegExp(`\\b${target.trim()}\\b(?!')`).test(title(host.cardName));
}

/** How many Artifacts `host` can have on it, counting `artifact`. 0 means
 *  `artifact` can't go there. */
export function artifactLimit(host: AttachRuleCard, artifact: AttachRuleCard): number {
  if (!isArtifactKind(artifact.cardType)) return 0;
  const phrase = holdPhrases(host).find((p) => p.split(' or ').some((wanted) => covers(wanted, artifact)));
  if (phrase) return countIn(phrase);
  return saysItGoesOn(artifact, host) ? 1 : 0;
}

/** Where an Artifact that was `steps` deep in front of `host` sits once it comes
 *  off: about where it was drawn, down and to the right. Positions are stored as
 *  fractions of the zone and the server doesn't know the card size, so this is a
 *  close guess, not the exact spot. */
export function peekPosition(
  host: { posX: string; posY: string },
  steps: number,
): { posX: string; posY: string } {
  const shift = (pos: string, by: number) => (pos === '' ? '' : String(parseFloat(pos) + by * steps));
  return { posX: shift(host.posX, 0.015), posY: shift(host.posY, 0.06) };
}
