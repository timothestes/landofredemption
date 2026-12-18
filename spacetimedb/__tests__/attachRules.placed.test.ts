import { describe, it, expect } from 'vitest';
import { CARDS, type CardData } from '@/lib/cards/lookup';
import { attachKind, goesOnAsPlaced, placedOnWhat } from '../src/attachRules';

const titleOf = (name: string) => name.replace(/\s*[[(].*$/, '');
const placed = (c: CardData) => ({ cardName: c.name, cardType: c.type, specialAbility: c.specialAbility });
const host = (cardName: string, cardType: string) => ({ cardName, cardType });

const HERO = host('Some Hero', 'Hero');
const EVIL = host('Some Evil Character', 'Evil Character');
const SOUL = host('Lost Soul "Wanderer" [Jeremiah 50:6]', 'Lost Soul');
const ARTIFACT = host('Some Artifact', 'Artifact');
const FORTRESS = host('Some Fortress', 'Fortress');
const ENHANCEMENT = host('Some Enhancement', 'GE');
const KINDS = { HERO, EVIL, SOUL, ARTIFACT, FORTRESS, ENHANCEMENT };

/** The Territory-class Enhancements that stay on a card, by title. */
const territoryPlaced = CARDS.filter(
  (c) => /\b(GE|EE)\b/.test(c.type) && /territory/i.test(c.class) && placedOnWhat(c.specialAbility) !== null,
);
const byTitle = (title: string) => {
  const found = territoryPlaced.filter((c) => titleOf(c.name) === title);
  if (found.length === 0) throw new Error(`No placed card titled ${title}`);
  return found;
};
/** Which of the plain cards above `card` goes on. */
const goesOn = (c: CardData) =>
  Object.entries(KINDS).filter(([, h]) => goesOnAsPlaced(placed(c), h)).map(([name]) => name);

describe('placedOnWhat', () => {
  it('reads what the card is placed on', () => {
    expect(placedOnWhat('Place on your clay or purple Hero: Protect Hero from withdraw.')).toBe('your clay or purple hero');
    expect(placedOnWhat('Search deck for Isaiah. Place on Isaiah: While in battle, Isaiah has Site Access.')).toBe('isaiah');
    expect(placedOnWhat('You may place this card on an Artifact: Negate that Artifact.')).toBe('an artifact');
    expect(placedOnWhat('Search deck for The Holy Spirit. Place this on your disciple: It gains clay brigade.')).toBe('your disciple');
  });

  it('reads past the full stops in N.T. and O.T.', () => {
    expect(placedOnWhat('Place on your N.T. human Hero: If your N.T. human Hero fails a rescue attempt, discard this.'))
      .toBe('your nt human hero');
  });

  it('is null for a card placed in Territory, beneath a deck, or not placed at all', () => {
    expect(placedOnWhat('Place in territory: Each upkeep, you may draw 1.')).toBeNull();
    expect(placedOnWhat('If used by a multi-color Magician, you may place this card beneath deck.')).toBeNull();
    expect(placedOnWhat('Create 2 Evil Character tokens. Place each of those tokens on a human Hero.')).toBeNull();
    expect(placedOnWhat('Draw 1 (or 2 if used by Gabriel).')).toBeNull();
    expect(placedOnWhat('')).toBeNull();
  });
});

describe('goesOnAsPlaced: every Territory-class Enhancement that is placed on a card', () => {
  // A new set may add to these, so only what is here is checked.
  const ON_A_CHARACTER = [
    'A Royal Priesthood', "Asa's Good Reign", 'Belt of Truth', 'Breastplate of Righteousness', "Christ's Triumph",
    'Coming of the Spirit', 'Crooked Ways', 'Destructive Sin', 'Faith of Enoch', 'Faithfulness', 'Gentleness',
    'Goodness', 'Hating the Light', 'Helmet of Salvation', "Hiding Joseph's Cup", 'Joy', "Judas' Plot", 'Kindness',
    "King's Pomp", 'Large Tree', 'Lay Down Your Life', 'Love', 'Love of Money', "Nicolaitan's Teaching",
    "Nicolatian's Teaching", 'Patience', 'Peace', 'Roman Citizenship', 'Self Control', 'Shield of Faith',
    'Shoes of Peace', "Slayer's Glee", 'Spirit of Elijah', 'Sword of the Spirit', 'Temptation in the Wilderness',
    'Turn to Egypt', 'Warring with Saints', 'Wheel within a Wheel',
  ];

  it.each(ON_A_CHARACTER)('%s goes on a character, and nothing else', (title) => {
    for (const c of byTitle(title)) expect(goesOn(c), c.name).toEqual(['HERO', 'EVIL']);
  });

  it('does not check a brigade, a testament or an alignment: conversions are not tracked', () => {
    const [faithfulness] = byTitle('Faithfulness');
    expect(goesOnAsPlaced(placed(faithfulness), host('Goliath (LoC)', 'Evil Character'))).toBe(true);
    expect(goesOnAsPlaced(placed(faithfulness), host('Some Token', 'Hero Token'))).toBe(true);
  });

  it('Examining the Scriptures goes on a Lost Soul or a character', () => {
    for (const c of byTitle('Examining the Scriptures')) expect(goesOn(c)).toEqual(['HERO', 'EVIL', 'SOUL']);
  });

  it('knows a Lost Soul by its type on the game server too', () => {
    const [examining] = byTitle('Examining the Scriptures');
    expect(goesOnAsPlaced(placed(examining), host('Lost Soul "Meek"', 'LS'))).toBe(true);
    expect(goesOnAsPlaced(placed(examining), host('Lost Soul Token', 'TOKEN_LS'))).toBe(true);
  });

  it('Image of Jealousy goes on a character or a Fortress', () => {
    for (const c of byTitle('Image of Jealousy')) expect(goesOn(c)).toEqual(['HERO', 'EVIL', 'FORTRESS']);
  });

  it('Overlooked Ordinances goes on an Artifact, Covenant or Curse only', () => {
    for (const c of byTitle('Overlooked Ordinances')) {
      expect(goesOn(c)).toEqual(['ARTIFACT']);
      expect(goesOnAsPlaced(placed(c), host('Covenant with Noah (PoC)', 'Covenant'))).toBe(true);
    }
  });

  it("Corrupted Temple goes on Solomon's Temple only", () => {
    for (const c of byTitle('Corrupted Temple')) {
      expect(goesOn(c)).toEqual([]);
      expect(goesOnAsPlaced(placed(c), host("Solomon's Temple (FoM)", 'Fortress'))).toBe(true);
      expect(goesOnAsPlaced(placed(c), host("Herod's Temple (GoC)", 'Fortress'))).toBe(false);
    }
  });

  it('a card that names a character goes on that character only', () => {
    for (const c of byTitle('Faith of Abraham')) {
      expect(goesOn(c)).toEqual([]);
      expect(goesOnAsPlaced(placed(c), host('Abraham (CoW)', 'Hero'))).toBe(true);
      expect(goesOnAsPlaced(placed(c), host('Abraham, the Friend of God', 'Hero'))).toBe(true);
      expect(goesOnAsPlaced(placed(c), host("Abraham's Servant", 'Hero'))).toBe(false);
      expect(goesOnAsPlaced(placed(c), host('Isaac', 'Hero'))).toBe(false);
    }
    for (const c of byTitle("Isaiah's Call")) {
      expect(goesOnAsPlaced(placed(c), host('Isaiah (FoOF)', 'Hero'))).toBe(true);
      expect(goesOnAsPlaced(placed(c), HERO)).toBe(false);
    }
  });

  it("Herod's Treachery goes on any character: which Herod is left to the players", () => {
    for (const c of byTitle("Herod's Treachery")) expect(goesOn(c)).toEqual(['HERO', 'EVIL']);
  });

  it('has a rule for every one of them', () => {
    const anyHost = [
      ...Object.values(KINDS), host('Abraham', 'Hero'), host('Isaiah', 'Hero'), host("Solomon's Temple", 'Fortress'),
    ];
    for (const c of territoryPlaced) {
      expect(anyHost.some((h) => goesOnAsPlaced(placed(c), h)), `${c.name}: ${placedOnWhat(c.specialAbility)}`).toBe(true);
    }
    expect(new Set(territoryPlaced.map((c) => titleOf(c.name))).size).toBeGreaterThanOrEqual(45);
  });
});

describe('goesOnAsPlaced: what never is', () => {
  it('is false for a card that is not an Enhancement', () => {
    expect(goesOnAsPlaced({ cardType: 'Hero', specialAbility: 'Place on a Hero: Negate it.' }, HERO)).toBe(false);
    expect(goesOnAsPlaced({ cardType: 'Curse', specialAbility: 'Place on a Hero or good Fortress.' }, HERO)).toBe(false);
  });

  it('is false for an Enhancement placed in Territory', () => {
    const famine = CARDS.find((c) => c.name.startsWith('7 Years of Famine'))!;
    expect(goesOnAsPlaced(placed(famine), HERO)).toBe(false);
  });

  it('does not throw on odd wording', () => {
    const odd = { cardType: 'GE', specialAbility: "Place on widows' tables) to search (deck." };
    expect(() => goesOnAsPlaced(odd, HERO)).not.toThrow();
  });
});

describe('attachKind', () => {
  const card = (name: string) => {
    const found = CARDS.find((c) => c.name === name);
    if (!found) throw new Error(`No card named ${name}`);
    return placed(found);
  };

  it('is "placed" for a placed Enhancement on a card it goes on', () => {
    expect(attachKind(placed(byTitle('Joy')[0]), HERO)).toBe('placed');
    expect(attachKind(placed(byTitle('Overlooked Ordinances')[0]), ARTIFACT)).toBe('placed');
  });

  it('is "artifact" for an Artifact on its holder', () => {
    expect(attachKind(card("David's Harp (Promo)"), HERO)).toBe('artifact');
  });

  it('is "weapon" for everything else, including a weapon whose words place it elsewhere', () => {
    expect(attachKind(card('Sword of Punishment'), HERO)).toBe('weapon');
    // Chariots of the Sun is a weapon that can be placed on Solomon's Temple.
    const chariots = placed(CARDS.find((c) => /^Chariots of the Sun/.test(c.name))!);
    expect(attachKind(chariots, EVIL)).toBe('weapon');
    // A Forge card's words are blank on the game server.
    expect(attachKind({ cardName: 'Joy', cardType: 'GE', specialAbility: '' }, HERO)).toBe('weapon');
  });
});
