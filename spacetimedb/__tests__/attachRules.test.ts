import { describe, it, expect } from 'vitest';
import { CARDS, classIsWeapon, type CardData } from '@/lib/cards/lookup';
import { artifactLimit, attachesAsArtifact, holdCount, isArtifactKind, peekPosition, type AttachRuleCard } from '../src/attachRules';

const toRule = (c: CardData): AttachRuleCard => ({
  cardName: c.name, cardType: c.type, identifier: c.identifier, brigade: c.brigade, reference: c.reference,
});

function card(name: string, set?: string): AttachRuleCard {
  const found = CARDS.find((c) => c.name === name && (set === undefined || c.set === set));
  if (!found) throw new Error(`No card named ${name}`);
  return toRule(found);
}

const titleOf = (name: string) => name.replace(/\s*[[(].*$/, '');
const titles = (cards: CardData[]) => [...new Set(cards.map((c) => titleOf(c.name)))].sort();

const plain = (cardName: string, cardType: string): AttachRuleCard =>
  ({ cardName, cardType, identifier: '', brigade: '', reference: '' });
const plainArtifact = plain('Some Artifact', 'Artifact');
const plainHero = plain('Some Hero', 'Hero');
const plainFortress = plain('Some Fortress', 'Fortress');

describe('artifactLimit: cards that hold an Artifact', () => {
  it('is one for a temple', () => {
    const veil = card('Temple Veil (GoC)');
    expect(artifactLimit(card('The Tabernacle'), veil)).toBe(1);
    expect(artifactLimit(card("Herod's Temple (GoC)"), veil)).toBe(1);
  });

  it('is two for either printing of Book of the Covenant', () => {
    const noah = card('Covenant with Noah (PoC)');
    expect(artifactLimit(card('Book of the Covenant'), noah)).toBe(2);
    expect(artifactLimit(card('Book of the Covenant (PoC)'), noah)).toBe(2);
  });

  it('is unlimited for The Fall of Man', () => {
    expect(artifactLimit(card('The Fall of Man'), card('Cursed Ground'))).toBe(Infinity);
  });

  it("covers the old Solomon's Temple, whose identifier line is empty", () => {
    expect(card("Solomon's Temple (Pa)").identifier).toBe('');
    expect(artifactLimit(card("Solomon's Temple (Pa)"), card('Temple Veil (GoC)'))).toBe(1);
  });

  it('is zero for a Fortress that holds characters', () => {
    expect(artifactLimit(card('Chamber of Angels'), plainArtifact)).toBe(0);
    expect(artifactLimit(card('Fishing Boat'), plainArtifact)).toBe(0);
  });

  it('is zero for anything that is not an Artifact, Covenant or Curse', () => {
    expect(artifactLimit(card('The Tabernacle'), plainHero)).toBe(0);
  });

  // Every holder in the catalog and what it takes, by title. A new set may add
  // to these, so only what is here is checked, not that there is nothing else.
  const HOLDS: Record<string, string[]> = {
    Areopagus: ['Golden Calf', 'Shrine to Artemis', 'Household Idols'],
    'Assyrian Laborers': ['Incurable'],
    'Bethlehem Stable': ['The Manger'],
    'Book of the Covenant': ['Covenant with Noah', 'Tree of Life', 'I Am Refuge'],
    'Corrupted Temple': ['Asherah Pole'],
    'Cursed Egyptians': ['Oppressed and Robbed'],
    Damascus: ['Overtaken'],
    'False Prophets': ['Overtaken'],
    Golgotha: ['The Cross'],
    'High Places': ['Altar of Dagon', 'Unknown Nation'],
    "High Priest's Palace": ['Unholy Writ', 'Thirty Pieces of Silver'],
    Jericho: ["Goliath's Curse"],
    "Noah's Ark": ['Covenant with Noah', 'The Rainbow', 'Pitch and Gopher Wood'],
    Pithom: ['Given Over to Egypt'],
    Rahab: ['Stalks of Flax'],
    'Saul of Tarsus': ['Unholy Writ'],
    'Simon of Cyrene': ['Cross Beams of the Cross'],
    Sychar: ['Samaritan Water Jar'],
    'Temple of Dagon': ['Altar of Dagon'],
    'The Empty Tomb': ['Burial Shroud'],
    'The Fall of Man': ["Serpent's Curse", 'Cursed Ground', 'Birthing Pains'],
    Transgressors: ['Cursed Ground'],
  };
  const printings = (name: string) => CARDS.filter((c) => titleOf(c.name) === name);
  const takes = (host: string, artifact: string) =>
    printings(host).some((h) => printings(artifact).some((a) => artifactLimit(toRule(h), toRule(a)) > 0));

  it.each(Object.entries(HOLDS))('%s takes %j', (host, artifacts) => {
    for (const a of artifacts) expect(takes(host, a), a).toBe(true);
  });

  it.each([
    ['Book of the Covenant', ['Unrighteous Reward', 'Broken Covenant', 'Covenant with Death', 'Ark of the Covenant']],
    ['Jericho', ['Incurable', 'Covenant with Noah', 'Golden Calf']],
    ['Cursed Egyptians', ['Broken Covenant', 'Flee from Enemies', 'Covenant with Moses']],
    ['Assyrian Laborers', ['Go Into Captivity', 'Covenant with David']],
    ["Noah's Ark", ['Covenant of Salt', 'Covenant with Levi']],
    ['Simon of Cyrene', ['The Cross']],
    ['The Fall of Man', ['Covenant with Adam', 'Wasting Disease']],
    ['High Places', ['Ark of the Covenant', 'Unholy Writ']],
    ["High Priest's Palace", ['Priestly Breastplate']],
    ['Golgotha', ['Cross Beams of the Cross']],
  ])('%s refuses %j', (host, artifacts) => {
    for (const a of artifacts) {
      expect(printings(a).length, a).toBeGreaterThan(0);
      expect(takes(host, a), a).toBe(false);
    }
  });

  it('gives a plain Artifact nowhere to go', () => {
    expect(CARDS.filter((c) => artifactLimit(toRule(c), plainArtifact) > 0).map((c) => c.name)).toEqual([]);
  });
});

describe('artifactLimit: temples only hold their own Artifacts', () => {
  const TEMPLES: Record<string, AttachRuleCard> = {
    Tabernacle: card('The Tabernacle (Promo)'),
    Solomon: card("Solomon's Temple (RoA)"),
    Zerubbabel: card("Zerubbabel's Temple (LoC)"),
    Herod: card("Herod's Temple (GoC)"),
    Heavenly: card('Heavenly Temple (RoJ)'),
  };
  const templesFor = (artifact: AttachRuleCard) =>
    Object.keys(TEMPLES).filter((name) => artifactLimit(TEMPLES[name], artifact) > 0);

  // The ORDIR's five lists, read the other way round: each title, and every
  // temple it belongs in.
  const EXPECTED: Record<string, string[]> = {
    "Aaron's Staff": ['Tabernacle', 'Solomon'],
    'Altar of Burnt Offering': ['Tabernacle', 'Solomon', 'Zerubbabel', 'Herod'],
    'Altar of Incense': ['Tabernacle', 'Solomon', 'Zerubbabel', 'Herod'],
    'Ark of the Covenant': ['Tabernacle', 'Solomon', 'Heavenly'],
    'Book of the Covenant': ['Tabernacle', 'Solomon', 'Zerubbabel'],
    'Book of the Law': ['Tabernacle', 'Solomon', 'Zerubbabel'],
    'Golden Censer': ['Heavenly'],
    'Golden Cherubim': ['Solomon', 'Zerubbabel', 'Herod'],
    'Holy of Holies': ['Tabernacle', 'Solomon', 'Zerubbabel', 'Herod'],
    'Lampstand of the Sanctuary': ['Tabernacle', 'Solomon', 'Zerubbabel', 'Herod'],
    'Pot of Manna': ['Tabernacle', 'Solomon'],
    'Seven Lamps of Fire': ['Heavenly'],
    'Table of Showbread': ['Tabernacle', 'Solomon', 'Zerubbabel', 'Herod'],
    'Tables of the Law': ['Tabernacle', 'Solomon'],
    'Temple Veil': ['Tabernacle', 'Solomon', 'Zerubbabel', 'Herod'],
    'The Book of Life': ['Heavenly'],
    'The Bronze Laver': ['Tabernacle', 'Solomon', 'Zerubbabel', 'Herod'],
    'The Golden Altar': ['Heavenly'],
    'The Golden Lampstand': ['Tabernacle', 'Solomon', 'Herod'],
    'The Great White Throne': ['Heavenly'],
    'The Sea of Glass': ['Heavenly'],
    'Windows of Narrow Light': ['Solomon', 'Zerubbabel', 'Herod'],
  };

  it.each(Object.entries(EXPECTED))('puts every printing of %s in %j', (name, temples) => {
    const printings = CARDS.filter((c) => isArtifactKind(c.type) && titleOf(c.name) === name);
    expect(printings.length).toBeGreaterThan(0);
    for (const c of printings) expect(templesFor(toRule(c)), `${c.name} {${c.set}}`).toEqual(temples);
  });

  it('keeps every other Artifact, Covenant and Curse out of all five', () => {
    const others = CARDS.filter((c) => isArtifactKind(c.type) && !(titleOf(c.name) in EXPECTED));
    // A new set may print a labelled Artifact the list above doesn't have yet.
    const unlabelled = others.filter((c) => !/temple|tabernacle/i.test(c.identifier));
    expect(unlabelled.filter((c) => templesFor(toRule(c)).length > 0).map((c) => c.name)).toEqual([]);
  });

  it('treats every printing of a temple alike', () => {
    const printings = (name: string) => CARDS.filter((c) => c.type === 'Fortress' && titleOf(c.name) === name);
    const book = card('Book of the Covenant (PoC)');
    const censer = card('Golden Censer (RoJ)');
    for (const name of ['The Tabernacle', "Solomon's Temple", "Zerubbabel's Temple"]) {
      expect(printings(name).length).toBeGreaterThan(0);
      for (const t of printings(name)) {
        expect(artifactLimit(toRule(t), book), t.name).toBe(1);
        expect(artifactLimit(toRule(t), censer), t.name).toBe(0);
      }
    }
    for (const t of printings("Herod's Temple")) expect(artifactLimit(toRule(t), book), t.name).toBe(0);
    for (const t of printings('Heavenly Temple')) {
      expect(artifactLimit(toRule(t), book), t.name).toBe(0);
      expect(artifactLimit(toRule(t), censer), t.name).toBe(1);
    }
  });

  it("follows the first Zerubbabel's Temple as printed: any temple Artifact but the two it names", () => {
    const first = card("Zerubbabel's Temple");
    expect(artifactLimit(first, card('Pot of Manna'))).toBe(1);
    expect(artifactLimit(first, card('Ark of the Covenant (Ki)'))).toBe(0);
    expect(artifactLimit(first, card('Tables of the Law'))).toBe(0);
  });

  it('keeps temple Artifacts off holders that ask for something else', () => {
    for (const host of ['High Places (LoC)', 'Jericho (CoW)', 'Book of the Covenant (PoC)']) {
      expect(artifactLimit(card(host), card('Golden Censer (RoJ)')), host).toBe(0);
      expect(artifactLimit(card(host), card('Ark of the Covenant (Ki)')), host).toBe(0);
    }
  });

  it('reads the label on a card the list has never heard of', () => {
    const fresh = (identifier: string): AttachRuleCard => ({ ...plain('Brand New', 'Artifact'), identifier });
    expect(templesFor(fresh('Heavenly Temple'))).toEqual(['Heavenly']);
    expect(templesFor(fresh('Gospel, Herod’s Temple Artifact'))).toEqual(['Solomon', 'Herod']);
    expect(templesFor(fresh('[Tabernacle, Temple] Exodus'))).toEqual(['Tabernacle', 'Solomon']);
    expect(templesFor(fresh('X = # of your Tabernacle Priests'))).toEqual([]);
  });
});

describe('artifactLimit: Artifacts that say where they go', () => {
  const ring = card("King's Signet Ring (LoC)");

  it('lets a described character be any character', () => {
    expect(artifactLimit(plainHero, ring)).toBe(1);
    expect(artifactLimit({ ...plainHero, cardType: 'Evil Character' }, ring)).toBe(1);
  });

  it('keeps it off a Fortress it does not name', () => {
    expect(artifactLimit(plainFortress, ring)).toBe(0);
  });

  it("puts Pitch and Gopher Wood on every Noah's Ark, whichever apostrophe it was typed with", () => {
    for (const pitch of CARDS.filter((c) => c.name.startsWith('Pitch and Gopher Wood'))) {
      for (const ark of CARDS.filter((c) => /^Noah.s Ark/.test(c.name))) {
        expect(artifactLimit(toRule(ark), toRule(pitch)), `${pitch.name} on ${ark.name}`).toBe(1);
      }
      expect(artifactLimit(plainFortress, toRule(pitch))).toBe(0);
      expect(artifactLimit(plainHero, toRule(pitch))).toBe(0);
    }
  });

  it('wants the whole name, not a name that contains it', () => {
    expect(artifactLimit(card("Moses' Parents"), card('Moses’ Staff (PoC)'))).toBe(0);
    expect(artifactLimit(toRule(CARDS.find((c) => c.name.startsWith('Simon the Magician'))!), card('Gifts of the Magi (GoC)'))).toBe(0);
    expect(artifactLimit(toRule(CARDS.find((c) => c.name.startsWith('Simon Peter'))!), card('Four-Drachma Coin (GoC)'))).toBe(1);
  });

  it('leaves an ordinary Artifact off an ordinary character', () => {
    expect(artifactLimit(plainHero, plainArtifact)).toBe(0);
  });

  it('finds these Artifacts for a described character in the catalog', () => {
    expect(titles(CARDS.filter((c) => artifactLimit(plainHero, toRule(c)) > 0))).toEqual(expect.arrayContaining([
      "King's Signet Ring",
      'Magic Charms',
      "Magicians' Staves/Magicians' Snakes",
      'Matthew’s Begats',
      'Priestly Breastplate',
      'Ridicule',
    ]));
  });

  it.each([
    ["David's Harp", 'David'],
    ['Four-Drachma Coin', 'Peter'],
    ['Gifts of the Magi', 'The Magi'],
    ['Iron Pan', 'Ezekiel'],
    ['Letter to the Philippians', 'Epaphroditus'],
    ['Moses’ Staff', 'Moses'],
    ['Wool Fleece', 'Gideon'],
  ])('puts %s on %s and nobody else', (artifact, host) => {
    const a = CARDS.filter((c) => titleOf(c.name) === artifact && /may be activated on/i.test(c.identifier));
    const h = CARDS.filter((c) => titleOf(c.name) === host);
    expect(a.length * h.length).toBeGreaterThan(0);
    for (const x of a) {
      for (const y of h) expect(artifactLimit(toRule(y), toRule(x)), `${x.name} on ${y.name}`).toBe(1);
      expect(artifactLimit(plainHero, toRule(x))).toBe(0);
    }
  });
});

describe('attachesAsArtifact', () => {
  it('treats I Am Refuge as a weapon on a character and a Covenant on a Book', () => {
    const refuge = toRule(CARDS.find((c) => /^I Am Refuge/i.test(c.name))!);
    expect(attachesAsArtifact(refuge, plainHero)).toBe(false);
    expect(attachesAsArtifact(refuge, card('Book of the Covenant (PoC)'))).toBe(true);
  });

  it('names every Artifact, Covenant or Curse in the catalog that is also a weapon', () => {
    const both = CARDS.filter((c) => isArtifactKind(c.type) && classIsWeapon(c.class));
    expect(both.length).toBeGreaterThan(0);
    for (const c of both) expect(attachesAsArtifact(toRule(c), plainHero), c.name).toBe(false);
  });

  it('is true for an ordinary Artifact on a character, and false for a sword', () => {
    expect(attachesAsArtifact(card("David's Harp (Promo)"), plainHero)).toBe(true);
    expect(attachesAsArtifact(card('Sword of Punishment'), plainHero)).toBe(false);
  });
});

describe('holdCount', () => {
  it('is how many cards the holder says it holds, without knowing what they are', () => {
    expect(holdCount(card('Book of the Covenant'))).toBe(2);
    expect(holdCount(card('The Tabernacle'))).toBe(1);
    expect(holdCount(card('The Fall of Man'))).toBe(Infinity);
    expect(holdCount(plainHero)).toBe(0);
  });
});

describe('peekPosition', () => {
  it('moves down and to the right of the host, further for each step', () => {
    const one = peekPosition({ posX: '0.5', posY: '0.5' }, 1);
    const two = peekPosition({ posX: '0.5', posY: '0.5' }, 2);
    expect(Number(one.posX)).toBeGreaterThan(0.5);
    expect(Number(one.posY)).toBeGreaterThan(0.5);
    expect(Number(two.posX)).toBeGreaterThan(Number(one.posX));
  });
  it('leaves an unplaced card unplaced', () => {
    expect(peekPosition({ posX: '', posY: '' }, 1)).toEqual({ posX: '', posY: '' });
  });
});

describe('isArtifactKind', () => {
  it('is Artifacts, Covenants and Curses', () => {
    expect(['Artifact', 'Covenant', 'Curse'].every(isArtifactKind)).toBe(true);
    expect(['Hero', 'Evil Character', 'Fortress', 'GE', 'EE', 'Site'].some(isArtifactKind)).toBe(false);
  });
});
