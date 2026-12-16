import { describe, it, expect } from 'vitest';
import { CARDS, classIsWeapon, type CardData } from '@/lib/cards/lookup';
import { artifactLimit, attachesAsArtifact, isArtifactKind, peekPosition, type AttachRuleCard } from '../src/attachRules';

const toRule = (c: CardData): AttachRuleCard => ({ cardName: c.name, cardType: c.type, identifier: c.identifier });

function card(name: string, set?: string): AttachRuleCard {
  const found = CARDS.find((c) => c.name === name && (set === undefined || c.set === set));
  if (!found) throw new Error(`No card named ${name}`);
  return toRule(found);
}

const titleOf = (name: string) => name.replace(/\s*[[(].*$/, '');
const titles = (cards: CardData[]) => [...new Set(cards.map((c) => titleOf(c.name)))].sort();

const plainArtifact: AttachRuleCard = { cardName: 'Some Artifact', cardType: 'Artifact', identifier: '' };
const plainHero: AttachRuleCard = { cardName: 'Some Hero', cardType: 'Hero', identifier: '' };
const plainFortress: AttachRuleCard = { cardName: 'Some Fortress', cardType: 'Fortress', identifier: '' };

describe('artifactLimit: cards that hold an Artifact', () => {
  it('is one for a temple', () => {
    expect(artifactLimit(card('The Tabernacle'), plainArtifact)).toBe(1);
    expect(artifactLimit(card("Herod's Temple (GoC)"), plainArtifact)).toBe(1);
  });

  it('is two for either printing of Book of the Covenant', () => {
    expect(artifactLimit(card('Book of the Covenant'), plainArtifact)).toBe(2);
    expect(artifactLimit(card('Book of the Covenant (PoC)'), plainArtifact)).toBe(2);
  });

  it('is unlimited for The Fall of Man', () => {
    expect(artifactLimit(card('The Fall of Man'), plainArtifact)).toBe(Infinity);
  });

  it("covers the old Solomon's Temple, whose identifier line is empty", () => {
    expect(card("Solomon's Temple (Pa)").identifier).toBe('');
    expect(artifactLimit(card("Solomon's Temple (Pa)"), plainArtifact)).toBe(1);
  });

  it('is zero for a Fortress that holds characters', () => {
    expect(artifactLimit(card('Chamber of Angels'), plainArtifact)).toBe(0);
    expect(artifactLimit(card('Fishing Boat'), plainArtifact)).toBe(0);
  });

  it('is zero for anything that is not an Artifact, Covenant or Curse', () => {
    expect(artifactLimit(card('The Tabernacle'), plainHero)).toBe(0);
  });

  // Not an exact list: a new set may add holders, and the rule should find them.
  it('finds these holders in the catalog', () => {
    expect(titles(CARDS.filter((c) => artifactLimit(toRule(c), plainArtifact) > 0))).toEqual(expect.arrayContaining([
      'Areopagus',
      'Assyrian Laborers',
      'Bethlehem Stable',
      'Book of the Covenant',
      'Corrupted Temple',
      'Cursed Egyptians',
      'Damascus',
      'False Prophets',
      'Golgotha',
      'Heavenly Temple',
      "Herod's Temple",
      'High Places',
      "High Priest's Palace",
      'Jericho',
      "Noah's Ark",
      'Pithom',
      'Rahab',
      'Rahab, the Defender / Rahab, the Proselyte',
      'Saul of Tarsus',
      'Simon of Cyrene',
      "Solomon's Temple",
      'Sychar',
      'Temple of Dagon',
      'The Empty Tomb',
      'The Fall of Man',
      'The Tabernacle',
      'Transgressors',
      "Zerubbabel's Temple",
    ]));
  });
});

describe('artifactLimit: Artifacts that say where they go', () => {
  const ring = card("King's Signet Ring (LoC)");

  it('lets one go on any character', () => {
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
    }
  });

  it('leaves an ordinary Artifact off an ordinary character', () => {
    expect(artifactLimit(plainHero, plainArtifact)).toBe(0);
  });

  it('finds these Artifacts in the catalog', () => {
    expect(titles(CARDS.filter((c) => artifactLimit(plainHero, toRule(c)) > 0))).toEqual(expect.arrayContaining([
      "David's Harp",
      'Four-Drachma Coin',
      'Gifts of the Magi',
      'Iron Pan',
      "King's Signet Ring",
      'Letter to the Philippians',
      'Magic Charms',
      "Magicians' Staves/Magicians' Snakes",
      'Matthew’s Begats',
      'Moses’ Staff',
      'Pitch and Gopher Wood',
      'Priestly Breastplate',
      'Ridicule',
      'Wool Fleece',
    ]));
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

describe('peekPosition', () => {
  it('moves up and to the left of the host, further for each step', () => {
    const one = peekPosition({ posX: '0.5', posY: '0.5' }, 1);
    const two = peekPosition({ posX: '0.5', posY: '0.5' }, 2);
    expect(Number(one.posX)).toBeLessThan(0.5);
    expect(Number(one.posY)).toBeLessThan(0.5);
    expect(Number(two.posX)).toBeLessThan(Number(one.posX));
  });
  it('stays inside the zone, and leaves an unplaced card unplaced', () => {
    expect(peekPosition({ posX: '0', posY: '0.01' }, 3)).toEqual({ posX: '0', posY: '0' });
    expect(peekPosition({ posX: '', posY: '' }, 1)).toEqual({ posX: '', posY: '' });
  });
});

describe('isArtifactKind', () => {
  it('is Artifacts, Covenants and Curses', () => {
    expect(['Artifact', 'Covenant', 'Curse'].every(isArtifactKind)).toBe(true);
    expect(['Hero', 'Evil Character', 'Fortress', 'GE', 'EE', 'Site'].some(isArtifactKind)).toBe(false);
  });
});
