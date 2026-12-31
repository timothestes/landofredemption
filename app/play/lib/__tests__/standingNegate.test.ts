import { describe, expect, it } from 'vitest';
import { resolveTokenCard } from '@/lib/cards/cardAbilities';
import { CARDS } from '@/lib/cards/lookup';
import { negatesLostSoulsFromOutside } from '../lostSouls';
import { preventsInBattle, type LoggedAction } from '../preventNext';
import { overruled, standingNegates } from '../standingNegate';
import { isLostSoul, type TableCard } from '../tableCard';

const ME = '1';
const OPP = '2';

/** A real card on the table: a Lost Soul or a Site in the Land of Bondage, any other in the Territory. */
function card(id: string, name: string, ownerId: string, over: Partial<TableCard> = {}): TableCard {
  const c = CARDS.find((x) => x.name === name) ?? resolveTokenCard(name);
  if (!c) throw new Error(`No card "${name}"`);
  return { id, name, img: c.imgFile, ownerId, zone: /lost soul|site/i.test(c.type) ? 'land-of-bondage' : 'territory', type: c.type, alignment: c.alignment,
    specialAbility: c.specialAbility, brigade: c.brigade, strength: c.strength, toughness: c.toughness, identifier: c.identifier, reference: c.reference, cardClass: c.class, notes: '', ...over };
}

const see = (cards: TableCard[], ruledOut?: Set<string>) => {
  const { working, hits } = standingNegates(cards, ruledOut);
  return {
    on: working.map(({ card: c, effect }) => `${c.id}${effect.sure ? '' : '?'}: ${effect.label}`),
    hits: Object.fromEntries([...hits].map(([id, h]) => [id, h.result])),
  };
};

const enosh = card('enosh', 'Enosh, the Worshiper / Enosh (Mortal) (LoC)', ME);
const meek = card('meek', 'Obed, the Servant / Obed, the Gift (LoC)', ME, { isMeek: true });
const theirArtifact = card('art', 'Holy of Holies (Roots)', OPP);
const theirSite = card('site', 'Dragon Raid (Promo)', OPP);
const theirSoul = card('soul', 'Lost Soul "Awake" [Ephesians 5:14 - TPC]', OPP);
const mySoul = card('mine', 'Lost Soul "Awake" [Ephesians 5:14 - TPC]', ME);
// An Artifact that leaves characters alone.
const harmless = card('art', "David's Harp", OPP);

describe('which cards negate from a Territory', () => {
  it('reads every one in the catalog whose text can be checked', () => {
    const names = CARDS.filter((c) => !isLostSoul(c) && negatesLostSoulsFromOutside(card('x', c.name, ME))?.sure).map((c) => c.name);
    expect([...new Set(names)].sort()).toMatchInlineSnapshot(`
      [
        "Achim, the Compiler / Achim, the Talmid (LoC)",
        "All the Curses (LoC)",
        "Altar of Ahaz [RR2]",
        "Amon, the Forsaken (LoC)",
        "Benedictus",
        "Distressing People (LoC)",
        "Dragon Raid (Promo)",
        "Enosh, the Worshiper / Enosh (Mortal) (LoC)",
        "I Am Redemption (Roots)",
        "I am Salvation",
        "Isaiah's Call",
        "Isaiah's Call [T2C AB]",
        "Isaiah's Call [T2C]",
        "James, the Fisherman / James, Son of Thunder (GoC)",
        "Kingdom of the Divine",
        "Kingdom of the Divine [T2C AB]",
        "Moses (CoW AB)",
        "Moses (CoW)",
        "Moses (Promo)",
        "Obed, the Servant / Obed, the Gift (LoC)",
        "Peter's Vision",
        "Resurrection Revealer (GoC)",
      ]
    `);
  });
});

describe('territory class characters that negate neutral cards', () => {
  it('Enosh, Obed and Achim work while you control a meek Hero', () => {
    for (const name of [enosh.name, 'Obed, the Servant / Obed, the Gift (LoC)', 'Achim, the Compiler / Achim, the Talmid (LoC)']) {
      const c = card('x', name, ME);
      const off = { on: [], hits: {} };
      const rest = [harmless, theirSite, theirSoul, mySoul];
      expect(see([c, ...rest]), name).toEqual(off);
      expect(see([c, meek, ...rest]), name).toEqual({ on: ['x: opponent’s neutral cards'], hits: { art: 'stopped', site: 'stopped', soul: 'stopped' } });
      // The opponent's meek Hero, one turned face down, or a captured one.
      expect(see([c, { ...meek, ownerId: OPP }, ...rest]), name).toEqual(off);
      expect(see([c, { ...meek, faceDown: true }, ...rest]), name).toEqual(off);
      expect(see([c, { ...meek, zone: 'land-of-bondage' }, ...rest]), name).toEqual(off);
      // In battle, a meek Hero is still one you control.
      expect(see([c, { ...meek, zone: 'battle' }, ...rest]).on, name).toHaveLength(1);
    }
  });

  it('counts a Hero without an ability as meek', () => {
    expect(see([enosh, card('t', 'Follower Token', ME), theirSoul]).hits).toEqual({ soul: 'stopped' });
  });

  it('stops when its own card is meek, face down, noted, or gone', () => {
    for (const over of [{ isMeek: true }, { faceDown: true }, { notes: 'Negated' }, { zone: 'discard' }, { zone: 'hand' }]) {
      expect(see([{ ...enosh, ...over }, meek, theirSoul])).toEqual({ on: [], hits: {} });
    }
  });

  it('James negates neutral cards on both sides while you control a meek disciple', () => {
    const james = card('james', 'James, the Fisherman / James, Son of Thunder (GoC)', ME);
    expect(see([james, meek, theirSoul, mySoul]).on).toEqual([]);
    expect(see([james, { ...meek, identifier: 'Disciple' }, theirSoul, mySoul])).toEqual({ on: ['james: neutral cards'], hits: { soul: 'stopped', mine: 'stopped' } });
  });

  it('Resurrection Revealer needs two Gospel angels, and is one', () => {
    const one = card('one', 'Resurrection Revealer (GoC)', ME);
    expect(see([one, theirSoul]).on).toEqual([]);
    expect(see([one, { ...one, id: 'two' }, theirSoul])).toEqual({ on: ['one: opponent’s neutral cards', 'two: opponent’s neutral cards'], hits: { soul: 'stopped' } });
  });

  it('leaves alone what is not neutral, has no ability, or is not in use', () => {
    const others = [
      card('fort', 'Kingdoms of the World (GoC)', OPP),
      card('tok', 'Daniel Soul Token', OPP),
      { ...harmless, faceDown: true },
      card('meekSoul', 'Lost Soul "Meek" [Revelation 3:17]', OPP),
      // Nothing but "cannot be prevented": a modifier.
      card('humble', 'Lost Soul "Humble" [James 4:6 (Proverbs 3:34) - EoT]', OPP),
      card('hero', 'Mighty Men', OPP),
    ];
    expect(see([enosh, meek, ...others]).hits).toEqual({});
  });

  it('spares an Artifact that cannot be negated, but not one that only a card in battle cannot', () => {
    expect(see([enosh, meek, card('lamp', 'The Golden Lampstand [RR2]', OPP)]).hits).toEqual({});
    expect(see([enosh, meek, card('trib', "Assyria's Tribute", OPP)]).hits).toEqual({ trib: 'stopped' });
  });

  it('is in doubt while another card may be negating the character', () => {
    expect(see([enosh, meek, theirSoul, card('m', 'Mary of Bethany / Mary, the Attentive (GoC)', OPP)])).toEqual({ on: ['enosh?: opponent’s neutral cards'], hits: { soul: 'maybe' } });
    expect(see([enosh, meek, theirArtifact])).toEqual({ on: ['enosh?: opponent’s neutral cards'], hits: { art: 'maybe' } });
    // "Negate opponents' evil cards in territories", "Negate N.T. humans in battle".
    expect(see([enosh, meek, card('p', 'Lost Soul "Pigs" [Luke 15:16 - RR2]', OPP)]).hits).toEqual({ p: 'stopped' });
  });

  it('two that negate each other are left to the players', () => {
    const [a, b] = [ME, OPP].map((o) => card(`c${o}`, 'All the Curses (LoC)', o));
    expect(see([a, b]).hits).toEqual({ c1: 'maybe', c2: 'maybe' });
    // Enosh negates theirs, so it does nothing to mine.
    expect(see([enosh, meek, a, b])).toEqual({ on: ['enosh: opponent’s neutral cards', 'c1: opponent’s neutral cards'], hits: { c2: 'stopped' } });
  });

  it('goes when the players say so', () => {
    const note = (text: string, previousNote: string): LoggedAction => ({ id: 1n, playerId: 1n, actionType: 'SET_NOTE',
      payload: JSON.stringify({ cardInstanceId: 'soul', note: text, previousNote }), timestamp: { microsSinceUnixEpoch: 0n } });
    expect(see([enosh, meek, theirSoul], overruled([note('', '')])).hits).toEqual({});
    // An ordinary note is not a ruling.
    expect(see([enosh, meek, theirSoul], overruled([note('mine', '')])).hits).toEqual({ soul: 'stopped' });
  });
});

describe('Kingdom of the Divine', () => {
  const kingdom = card('k', 'Kingdom of the Divine', ME);
  const token = card('tok', 'Daniel Soul Token', ME, { zone: 'territory' });
  const daniel = card('dan', 'Lost Soul "Stubborn" [Daniel 9:6] [T2C AB]', OPP);

  it('negates the other Lost Souls while a Daniel Lost Soul is in play', () => {
    expect(see([kingdom, theirSoul, mySoul]).on).toEqual([]);
    expect(see([kingdom, daniel, theirSoul, mySoul, harmless])).toEqual({ on: ['k: Lost Souls (except Daniel)'], hits: { soul: 'stopped', mine: 'stopped' } });
  });

  it('is turned on by its own token, wherever that lies', () => {
    expect(see([kingdom, token, theirSoul]).hits).toEqual({ soul: 'stopped' });
    expect(see([kingdom, { ...token, zone: 'land-of-bondage', ownerId: OPP }, theirSoul]).hits).toEqual({ soul: 'stopped' });
    expect(see([kingdom, { ...token, zone: 'land-of-redemption' }, theirSoul]).hits).toEqual({});
    expect(see([kingdom, card('h', 'Harvest Soul Token', OPP), theirSoul]).hits).toEqual({});
  });
});

describe('in a battle', () => {
  const pigs = card('pigs', 'Lost Soul "Pigs" [Luke 15:16 - RR2]', OPP);
  const enter = (c: TableCard): LoggedAction => ({ id: 1n, playerId: 1n, actionType: 'MOVE_CARDS_BATCH',
    payload: JSON.stringify({ toZone: 'battle', cards: [{ name: c.name, img: c.img, from: 'territory' }] }), timestamp: { microsSinceUnixEpoch: 0n } });

  it('"Pigs" is off while Enosh works, and back when he stops', () => {
    expect(preventsInBattle([], [enosh, meek, pigs], ME).mass).toEqual([]);
    expect(preventsInBattle([], [enosh, meek, pigs], ME).hits.get('pigs')).toMatchObject({ result: 'stopped', by: 'enosh' });
    expect(preventsInBattle([], [enosh, pigs], ME).mass).toHaveLength(1);
    // His own "Pigs" goes on.
    expect(preventsInBattle([], [enosh, meek, { ...pigs, ownerId: ME }], ME).mass).toHaveLength(1);
  });

  it('a Hero in battle that negates neutral cards negates "Pigs" too', () => {
    const abraham = card('abe', 'Abraham (CoW)', ME, { zone: 'battle' });
    expect(preventsInBattle([enter(abraham)], [abraham, pigs], ME).hits.get('pigs')).toMatchObject({ result: 'stopped', by: 'abe' });
  });

  it('stops when the character is negated in battle', () => {
    const fighting = { ...enosh, zone: 'battle' };
    const cards = [fighting, meek, theirSoul];
    expect(standingNegates(cards).hits.size).toBe(1);
    expect(standingNegates(cards, new Set(), new Map([['enosh', { result: 'stopped', word: 'NEGATED', actionId: '1' }]])).hits.size).toBe(0);
  });
});
