import { describe, expect, it } from 'vitest';
import { resolveTokenCard } from '@/lib/cards/cardAbilities';
import { CARDS } from '@/lib/cards/lookup';
import { negatesLostSoulsFromOutside, negatesPlaces } from '../lostSouls';
import { preventsInBattle, type LoggedAction } from '../preventNext';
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

const see = (cards: TableCard[], log: LoggedAction[] = []) => {
  const { standing, hits } = preventsInBattle(log, cards, undefined);
  return {
    on: standing.map(({ card: c, effect }) => `${c.id}${effect.sure ? '' : '?'}: ${effect.label}`),
    hits: Object.fromEntries([...hits].map(([id, h]) => [id, h.result])),
  };
};

let nextId = 1n;
const did = (actionType: string, payload: object): LoggedAction => ({ id: nextId++, playerId: 1n, actionType, payload: JSON.stringify(payload), timestamp: { microsSinceUnixEpoch: nextId * 10_000_000n } });
const plays = (c: TableCard, to = c.zone, from = 'hand') => did('MOVE_CARD', { cardInstanceId: c.id, cardName: c.name, cardImgFile: c.img, from, to });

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

  it('stops while another card negates the character', () => {
    expect(see([enosh, meek, theirSoul, card('m', 'Mary of Bethany / Mary, the Attentive (GoC)', OPP)])).toEqual({ on: ['m: characters'], hits: { enosh: 'stopped' } });
    // "Negate N.T. humans in battle" does nothing to him here.
    expect(see([enosh, meek, card('p', 'Lost Soul "Pigs" [Luke 15:16 - RR2]', OPP)]).hits).toEqual({ p: 'stopped' });
  });

  it('of two that negate each other, the one that was there first works', () => {
    const [a, b] = [ME, OPP].map((o) => card(`c${o}`, 'All the Curses (LoC)', o));
    expect(see([a, b], [plays(a), plays(b)])).toEqual({ on: ['c1: opponent’s neutral cards'], hits: { c2: 'stopped' } });
    expect(see([a, b], [plays(b), plays(a)])).toEqual({ on: ['c2: opponent’s neutral cards'], hits: { c1: 'stopped' } });
    // Enosh negates theirs, so it does nothing to mine.
    expect(see([enosh, meek, a, b], [plays(b), plays(a), plays(meek), plays(enosh)])).toEqual({ on: ['enosh: opponent’s neutral cards', 'c1: opponent’s neutral cards'], hits: { c2: 'stopped' } });
  });

  it('goes by when its "while" came true, not by when it was played', () => {
    const distressed = card('d', 'Lost Soul "Distressed" [Zephaniah 1:17]', OPP);
    const on = [enosh, meek, distressed];
    // Enosh first, but he does nothing yet as "Distressed" is drawn.
    expect(see(on, [plays(enosh), plays(distressed), plays(meek)]).hits).toEqual({ enosh: 'stopped' });
    expect(see(on, [plays(enosh), plays(meek), plays(distressed)]).hits).toEqual({ d: 'stopped' });
    // Turned meek only now.
    expect(see(on, [plays(enosh), plays(meek), plays(distressed), { ...plays(meek), actionType: 'MEEK' }]).hits).toEqual({ enosh: 'stopped' });
  });

  it('the one that was held back holds the other back once it is free (Discord, April 20, 2025)', () => {
    const distressed = card('d', 'Lost Soul "Distressed" [Zephaniah 1:17]', OPP);
    const mark = (c: TableCard, note: string, previousNote: string) => did('SET_NOTE', { cardInstanceId: c.id, note, previousNote });
    const log = [plays(meek), plays(distressed), plays(enosh), did('END_TURN', {}), mark(distressed, 'Negated', '')];
    expect(see([enosh, meek, { ...distressed, notes: 'Negated' }], log).on).toEqual(['enosh: opponent’s neutral cards']);
    expect(see([enosh, meek, distressed], [...log, did('END_TURN', {}), mark(distressed, '', 'Negated')]).hits).toEqual({ d: 'stopped' });
  });

  it('one that comes back in a later phase leaves alone what has become active (Discord, April 20, 2025)', () => {
    const notedThen = { ...enosh, notes: '' };
    const mark = (note: string, previousNote: string) => did('SET_NOTE', { cardInstanceId: 'enosh', note, previousNote });
    const phase = did('SET_PHASE', { phase: 'battle' });
    expect(see([notedThen, meek, theirSoul, theirSite], [plays(meek), plays(enosh), plays(theirSite), phase, mark('Negated', ''), plays(theirSoul), phase, mark('', 'Negated')]).hits).toEqual({});
  });

  it('goes when the players say so', () => {
    const note = (text: string, previousNote: string): LoggedAction => ({ id: 1n, playerId: 1n, actionType: 'SET_NOTE',
      payload: JSON.stringify({ cardInstanceId: 'soul', note: text, previousNote }), timestamp: { microsSinceUnixEpoch: 0n } });
    expect(see([enosh, meek, theirSoul], [note('', '')]).hits).toEqual({});
    // An ordinary note is not a ruling.
    expect(see([enosh, meek, theirSoul], [note('mine', '')]).hits).toEqual({ soul: 'stopped' });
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

  describe('active Artifacts, Covenants and Curses', () => {
    const hero = card('hero', 'Jonathan, son of Shimei', ME, { zone: 'battle' });
    const priest = card('priest', 'Zadok, Ark Carrier', ME, { zone: 'battle' });
    const angel = card('angel', 'Magnifying Multitude (GoC)', ME, { zone: 'battle' });
    const hit = (name: string, over: Partial<TableCard> = {}, ...more: TableCard[]) =>
      Object.keys(Object.fromEntries(preventsInBattle([did('GAME_STARTED', {}), ...[hero, priest, angel].map((c) => plays(c, 'battle', 'territory'))],
        [card('a', name, OPP, over), hero, priest, angel, ...more], ME).hits));

    it('negate the characters in battle', () => {
      expect(hit('Covenant with Death (FooF)')).toEqual(['hero', 'priest', 'angel']);
      // "(except good O.T. priests)"
      expect(hit('Holy of Holies (Roots)')).toEqual(['hero', 'angel']);
      expect(hit('Golden Calf')).toEqual(['hero', 'priest']);
      expect(hit('No More Pain')).toEqual([]);
      expect(hit("Darius' Decree [T2C]")).toEqual(['hero', 'priest', 'angel']);
    });

    it('only while active, and only where they say', () => {
      expect(hit('Covenant with Death (FooF)', { faceDown: true })).toEqual([]);
      expect(hit('Golden Calf (FoM)')).toEqual([]);
      expect(hit('Golden Calf (FoM)', {}, enosh)).toEqual(['enosh']);
    });
  });

  describe('a Hero that converts to meek in battle', () => {
    const james = card('james', 'James, the Fisherman / James, Son of Thunder (GoC)', ME);
    const disciple = { ...meek, identifier: 'Disciple' };
    const attack = plays(james, 'battle', 'territory');
    const converts = did('MEEK', { cardInstanceId: 'james' });
    const leaves = (to: string) => plays(james, to, 'battle');
    /** What is negated after each action. `row`: James as he lies there at the end of `log`. */
    const negated = (log: LoggedAction[], row: Partial<TableCard>, ...more: TableCard[]) => {
      const { hits } = preventsInBattle([did('GAME_STARTED', {}), ...log], [{ ...james, zone: 'battle', ...row }, theirSoul, mySoul, ...more], ME);
      return [...hits].filter(([, h]) => h.result === 'stopped').map(([id]) => id);
    };
    const both = ['soul', 'mine'];

    it('James is himself the meek disciple he waits for', () => {
      expect(negated([attack], {})).toEqual([]);
      expect(negated([attack, converts], { isMeek: true })).toEqual(both);
    });

    it('what he already negated stays negated as he converts', () => {
      expect(negated([attack], {}, disciple)).toEqual(both);
      expect(negated([attack, converts], { isMeek: true }, disciple)).toEqual(both);
    });

    it('it lasts until the battle is over when he goes home', () => {
      const home = { zone: 'territory', isMeek: true };
      const log = [did('GAME_STARTED', {}), attack, converts, leaves('territory')];
      expect(negated(log, home)).toEqual(both);
      // Also when he joins the battle again.
      expect(negated([...log, attack], { isMeek: true })).toEqual(both);
      expect(see([{ ...james, ...home }, theirSoul, mySoul], [...log, did('BATTLE_END', { cards: [] })])).toEqual({ on: [], hits: {} });
      expect(negated([...log, did('BATTLE_END', { cards: [] })], home)).toEqual([]);
    });

    it('it lasts when he is discarded, for as long as you control a meek disciple', () => {
      const log = [attack, converts, leaves('discard')];
      // A card that leaves play is turned back.
      expect(negated(log, { zone: 'discard', isMeek: false }, disciple)).toEqual(both);
      expect(negated(log, { zone: 'discard', isMeek: false })).toEqual([]);
    });

    it('he does nothing when he was meek as he came into battle, also once he is gone', () => {
      expect(negated([converts, attack], { isMeek: true }, disciple)).toEqual([]);
      const start = did('END_TURN', {});
      expect(negated([converts, start, attack], { isMeek: true }, disciple)).toEqual([]);
      expect(negated([converts, start, attack, leaves('discard')], { zone: 'discard', isMeek: false }, disciple)).toEqual([]);
    });

    it('turned back in battle, he is no longer the meek disciple', () => {
      const back = did('UNMEEK', { cardInstanceId: 'james' });
      expect(negated([attack, converts, back], { isMeek: false })).toEqual([]);
      expect(negated([attack, converts, back], { isMeek: false }, disciple)).toEqual(both);
      const undo = did('UNDO', { undone: [{ actionType: 'MEEK', payload: converts.payload }] });
      expect(negated([attack, converts, undo], { isMeek: false })).toEqual([]);
      expect(negated([attack, converts, undo], { isMeek: false }, disciple)).toEqual(both);
      // Meek as he came in, he starts when he is turned over.
      expect(negated([converts, attack, back], { isMeek: false }, disciple)).toEqual(both);
    });

    it('Simon the Zealous goes on negating Lost Souls', () => {
      const simon = card('simon', 'Simon the Zealous / Saint Simon (GoC)', ME, { zone: 'battle' });
      const log = [did('GAME_STARTED', {}), plays(simon, 'battle'), did('MEEK', { cardInstanceId: 'simon' })];
      const hit = (l: LoggedAction[], over: Partial<TableCard>) => [...preventsInBattle(l, [{ ...simon, ...over }, theirSoul], ME).hits.keys()];
      expect(hit(log, { isMeek: true })).toEqual(['soul']);
      expect(hit([...log, plays(simon, 'discard', 'battle')], { zone: 'discard' })).toEqual(['soul']);
    });
  });

  describe('"Accusers" and Enosh', () => {
    const accusers = card('acc', 'Lost Soul "Accusers" [Ezra 4:6]', OPP);
    const obed = card('obed', 'Obed, the Servant / Obed, the Gift (LoC)', ME);
    const attacks = { ...enosh, zone: 'battle' };
    const home = [plays(accusers), plays(meek), plays(enosh), did('SET_PHASE', { phase: 'battle' })];
    const fight = (cards: TableCard[], log: LoggedAction[]) => {
      const { hits } = preventsInBattle([did('GAME_STARTED', {}), ...log], cards, ME);
      return Object.fromEntries([...hits].map(([id, h]) => [id, `${h.result} ${h.by}`]));
    };

    it('he holds it back at home, and it comes back as he goes into battle (Discord, January 16, 2025)', () => {
      expect(see([enosh, meek, accusers], home).hits).toEqual({ acc: 'stopped' });
      expect(fight([attacks, meek, accusers], [...home, plays(enosh, 'battle', 'territory')])).toEqual({ enosh: 'stopped acc' });
    });

    it('he works when another one holds it back meanwhile', () => {
      const log = [...home, plays(obed), plays(enosh, 'battle', 'territory')];
      expect(fight([attacks, obed, meek, accusers], log)).toMatchObject({ acc: 'stopped obed' });
      expect(fight([attacks, obed, meek, accusers], log).enosh).toBeUndefined();
    });

    it('he negates it when it is drawn while he works in battle', () => {
      const log = [plays(meek), plays(enosh), plays(enosh, 'battle', 'territory'), plays(accusers, 'land-of-bondage', 'deck')];
      expect(fight([attacks, meek, accusers], log)).toEqual({ acc: 'stopped enosh' });
      // And it stays that way after he leaves the battle (Discord, May 27, 2025).
      const gone = [...log, plays(enosh, 'deck', 'battle')];
      expect(fight([{ ...enosh, zone: 'deck' }, meek, accusers], gone)).toEqual({ acc: 'stopped enosh' });
    });

    it('he negates a Lost Soul that a drag from the deck put in the Land of Bondage', () => {
      const drawn = did('MOVE_CARDS_BATCH', { toZone: 'hand', cards: [], redirectedLostSouls: [{ id: accusers.id, name: accusers.name, img: accusers.img, from: 'deck' }] });
      expect(fight([attacks, meek, accusers], [plays(meek), plays(enosh), plays(enosh, 'battle', 'territory'), drawn])).toEqual({ acc: 'stopped enosh' });
    });

    it('nothing slips in as he comes home (Discord, January 16, 2025)', () => {
      const distressed = card('d', 'Lost Soul "Distressed" [Zephaniah 1:17]', OPP);
      const log = [did('GAME_STARTED', {}), plays(distressed), plays(meek), plays(enosh), did('SET_PHASE', {}), plays(enosh, 'battle', 'territory')];
      expect(see([enosh, meek, distressed], log.slice(0, 4)).hits).toEqual({ enosh: 'stopped' });
      // In battle he is out of its reach.
      expect(fight([attacks, meek, distressed], log)).toEqual({ d: 'stopped enosh' });
      expect(see([enosh, meek, distressed], [...log, did('BATTLE_END', { kept: [] })]).hits).toEqual({ d: 'stopped' });
    });
  });
});

describe('Heroes that negate Sites, Artifacts or Fortresses', () => {
  const fight = (hero: string, others: TableCard[]) => {
    const h = card('hero', hero, ME, { zone: 'battle' });
    const now = preventsInBattle([plays(h)], [h, ...others], ME);
    return Object.fromEntries([...now.hits].map(([id, x]) => [id, x.result]));
  };
  const site = card('site', 'Dragon Raid (Promo)', OPP);
  const city = (zone: string) => card('city', 'Damascus (LoC)', OPP, { zone });
  const fort = card('fort', "Herod's Temple (Di)", OPP);

  it('Sites, and a City only in a Land of Bondage', () => {
    const inBondage = { ...site, zone: 'land-of-bondage' };
    expect(fight('Ananias of Damascus (EC)', [inBondage, harmless, fort, city('land-of-bondage')])).toEqual({ site: 'stopped', city: 'stopped' });
    expect(fight('Ananias of Damascus (EC)', [city('territory')])).toEqual({});
  });
  it('Fortresses, and a City in a Territory', () => {
    expect(fight('Daniel, the Apocalyptist (PoC)', [harmless, fort, city('territory')])).toEqual({ fort: 'stopped', city: 'stopped' });
  });
  it('active Artifacts, also what they restrict or negate', () => {
    const inactive = { ...harmless, id: 'off', faceDown: true };
    expect(fight('Cornelius (EC)', [harmless, inactive, fort, site])).toEqual({ art: 'stopped' });
  });
  it('only what the text names: O.T. Artifacts, all but Joshua Artifacts, and none it only discards', () => {
    expect(negatesPlaces('Negate O.T. Artifacts.')?.targets).toEqual([{ kind: 'artifact', sure: true, match: { testament: 'OT' } }]);
    expect(negatesPlaces('Negate Artifacts (except Joshua Artifacts).')?.except).toEqual([{ kind: 'artifact', sure: true, match: { books: ['Joshua'] } }]);
    for (const text of ['Negate all protect abilities on Heroes and Fortresses.', 'Negate and discard all idols and Curses.', 'Negate your idols and Curses.', 'Negate those Artifacts.', 'Negate Heroes and Sites in battle.']) {
      expect(negatesPlaces(text), text).toBeNull();
    }
  });
  it('an active Artifact negates Covenants', () => {
    const altar = card('altar', "Manasseh's Altar (FoM)", ME);
    const covenant = card('cov', "David's Harp", OPP, { type: 'Covenant' });
    expect(see([altar, covenant, harmless]).hits).toEqual({ cov: 'stopped' });
  });
});

describe('"Distressed" and the characters in Territories', () => {
  const distressed = card('d', 'Lost Soul "Distressed" [Zephaniah 1:17]', OPP);
  const jonah = card('jonah', 'Jonah (PoC)', ME);
  const jacob = card('jacob', 'Jacob (Israel) (CoW)', ME);
  const S = did('GAME_STARTED', {});
  const phase = () => did('SET_PHASE', { phase: 'x' });
  const mark = (c: TableCard, note: string, previousNote: string) => did('SET_NOTE', { cardInstanceId: c.id, note, previousNote });
  const fight = (cards: TableCard[], log: LoggedAction[]) =>
    Object.fromEntries([...preventsInBattle([S, ...log], cards, ME).hits].map(([id, h]) => [id, `${h.result} ${h.by}`]));

  it('negates territory class characters in other Territories, whichever came first', () => {
    const theirs = { ...jonah, id: 'theirs', ownerId: OPP };
    const stopped = { on: ['d: characters'], hits: { jonah: 'stopped' } };
    expect(see([distressed, jonah, theirs], [S, plays(distressed), plays(jonah), plays(theirs)])).toEqual(stopped);
    expect(see([distressed, jonah, theirs], [S, plays(jonah), plays(theirs), phase(), plays(distressed)])).toEqual(stopped);
  });

  it('leaves alone one that has no ability there', () => {
    const others = [
      card('none', 'Woman of Thebez', ME), card('battle', 'Jonathan, son of Shimei', ME), 
      { ...jonah, id: 'captured', zone: 'land-of-bondage' }, { ...jonah, id: 'aside', zone: 'set-aside' }, { ...jonah, id: 'down', faceDown: true },
      card('meekSide', 'Obed, the Servant / Obed, the Gift (LoC)', ME, { isMeek: true }),
    ];
    expect(see([distressed, ...others], [S, plays(distressed)]).hits).toEqual({});
  });

  it('goes by "cannot be negated"', () => {
    const star = card('star', 'The Fallen Star', ME);
    const samuel = card('sam', 'Samuel (CoW AB)', ME);
    // "Cannot be negated in battle" does not help in a Territory (Discord, November 21, 2025).
    expect(see([distressed, star, samuel], [S, plays(distressed), plays(star), plays(samuel)]).hits).toEqual({ star: 'stopped' });
    // "Cannot be prevented" helps only one that comes later.
    const spirit = card('spirit', 'The Ministering Spirit (GoC)', ME);
    expect(see([distressed, spirit], [S, plays(distressed), plays(spirit)]).hits).toEqual({});
    expect(see([distressed, spirit], [S, plays(spirit), plays(distressed)]).hits).toEqual({ spirit: 'stopped' });
  });

  it('leaves alone what became active while it was negated, and stops what comes later (Discord, September 30, 2024)', () => {
    const later = { ...jacob, id: 'later' };
    const log = [S, plays(distressed), plays(jonah), phase(), mark(distressed, 'Negated', ''), phase()];
    expect(see([{ ...distressed, notes: 'Negated' }, jonah], log).hits).toEqual({});
    const back = [...log, mark(distressed, '', 'Negated')];
    expect(see([distressed, jonah], back).hits).toEqual({});
    expect(see([distressed, jonah, later], [...back, plays(later)]).hits).toEqual({ later: 'stopped' });
    // Within one phase it starts over.
    expect(see([distressed, jonah], [S, plays(distressed), plays(jonah), phase(), mark(distressed, 'Negated', ''), mark(distressed, '', 'Negated')]).hits).toEqual({ jonah: 'stopped' });
  });

  it('is over when it is rescued (Discord, June 30, 2024)', () => {
    expect(see([{ ...distressed, zone: 'land-of-redemption', ownerId: ME }, jonah], [S, plays(distressed), plays(jonah), plays(distressed, 'land-of-redemption', 'land-of-bondage')]).hits).toEqual({});
  });

  it('lets go of one that goes into battle, and has it again when it comes home (Discord, January 16, 2025)', () => {
    const log = [plays(distressed), plays(jonah), phase(), plays(jonah, 'battle', 'territory')];
    expect(fight([distressed, { ...jonah, zone: 'battle' }, jacob], [plays(jacob), ...log])).toEqual({ jacob: 'stopped d' });
    expect(fight([distressed, jonah, jacob], [plays(jacob), ...log, plays(jonah, 'territory', 'battle')])).toEqual({ jacob: 'stopped d', jonah: 'stopped d' });
    expect(see([distressed, jonah], [S, ...log, did('BATTLE_END', { cards: ['jonah'], kept: [] })]).hits).toEqual({ jonah: 'stopped' });
  });

  it('negates one played during a battle, also when it was off until then', () => {
    const attacker = card('att', 'Jonathan, son of Shimei', ME);
    const start = [plays(attacker), phase(), plays(attacker, 'battle', 'territory')];
    const on = [{ ...attacker, zone: 'battle' }, distressed, jonah];
    expect(fight(on, [plays(distressed), ...start, plays(jonah)])).toEqual({ jonah: 'stopped d' });
    const off = [plays(distressed), plays(jacob), mark(distressed, 'Negated', ''), ...start, mark(distressed, '', 'Negated'), plays(jonah)];
    expect(fight([...on, jacob], off)).toEqual({ jonah: 'stopped d' });
  });

  it('leaves Jonah alone when Enosh, who held it back, goes into battle in a later phase', () => {
    const log = [plays(distressed), plays(jonah), did('END_TURN', {}), plays(meek), plays(enosh)];
    expect(see([distressed, jonah, meek, enosh], [S, ...log]).hits).toEqual({ enosh: 'stopped', jonah: 'stopped' });
    // This time he was there first.
    const first = [plays(meek), plays(enosh), did('END_TURN', {}), plays(distressed), plays(jonah)];
    const cards = [distressed, jonah, meek, enosh];
    expect(see(cards, [S, ...first]).hits).toEqual({ d: 'stopped' });
    const attacks = [...first, phase(), plays(enosh, 'battle', 'territory')];
    // In battle he negates it again.
    expect(fight([distressed, jonah, meek, { ...enosh, zone: 'battle' }], attacks)).toEqual({ d: 'stopped enosh' });
    // His meek Hero leaves: it is back, and Jonah stays active.
    const back = [...attacks, plays(meek, 'discard', 'territory')];
    expect(fight([distressed, jonah, { ...meek, zone: 'discard' }, { ...enosh, zone: 'battle' }], back)).toEqual({});
  });

  it('has nothing to undo on one that did all it does as it was played', () => {
    const egyptians = card('egy', 'Cursed Egyptians', ME);
    expect(see([distressed, egyptians], [S, plays(egyptians), phase(), plays(distressed)]).hits).toEqual({});
    expect(see([distressed, egyptians], [S, plays(distressed), phase(), plays(egyptians)]).hits).toEqual({ egy: 'stopped' });
  });

  describe('and Possessing Spirit, on the other side of the table', () => {
    const N = 'Possessing Spirit (GoC)';
    // "Distressed" is OPP's. `onMine`: OPP's spirit in my Territory; `onTheirs`: mine in OPP's.
    const onMine = card('ps', N, ME, { borrowed: true });
    const onTheirs = card('ps', N, OPP, { borrowed: true });

    it('is stopped where it is played (Discord, December 15, 2024)', () => {
      expect(see([distressed, onTheirs], [S, plays(distressed), phase(), plays(onTheirs)]).hits).toEqual({ ps: 'stopped' });
      expect(see([distressed, { ...onMine, borrowed: false }], [S, plays(distressed), phase(), plays(onMine)]).hits).toEqual({ ps: 'stopped' });
    });

    it('goes on when it was played where that does not reach (Discord, March 19, 2025)', () => {
      expect(see([distressed, onMine], [S, plays(distressed), phase(), plays(onMine)]).hits).toEqual({});
    });

    it('is stopped by one that comes after it, if that reaches the side it is on now', () => {
      expect(see([distressed, onMine], [S, plays(onMine), phase(), plays(distressed)]).hits).toEqual({ ps: 'stopped' });
      expect(see([distressed, onTheirs], [S, plays(onTheirs), phase(), plays(distressed)]).hits).toEqual({});
    });

    it('goes on when it was played in battle (Discord, July 10, 2026)', () => {
      const log = [plays(distressed), phase(), plays(onTheirs, 'battle'), plays(onTheirs, 'territory', 'battle')];
      expect(see([distressed, onTheirs], [S, ...log]).hits).toEqual({});
      expect(fight([distressed, onTheirs], log)).toEqual({});
      expect(fight([distressed, onMine], log)).toEqual({});
      // Until another one starts.
      const mary = card('m', 'Mary of Bethany / Mary, the Attentive (GoC)', OPP);
      expect(fight([distressed, onMine, mary], [...log, plays(mary)])).toEqual({ ps: 'stopped m' });
    });
  });

  it('is no different for Mary of Bethany, Moses and an active Artifact', () => {
    const mary = card('m', 'Mary of Bethany / Mary, the Attentive (GoC)', OPP);
    expect(see([mary, jonah], [S, plays(mary), plays(jonah)]).hits).toEqual({ jonah: 'stopped' });
    // "(except cloud cards)"
    const moses = card('mos', 'Moses (CoW)', OPP);
    expect(see([moses, jonah, jacob], [S, plays(moses), plays(jonah), plays(jacob)]).hits).toEqual({ jonah: 'stopped' });
    expect(see([theirArtifact, jonah], [S, plays(theirArtifact), plays(jonah)]).hits).toEqual({ jonah: 'stopped' });
  });
});

describe('"Negate evil cards" and "Negate good cards" reach every one in play with a working ability', () => {
  const S = did('GAME_STARTED', {});
  const theirs = [
    card('fort', "Pharaoh's Throne Room [IR]", OPP),
    card('placed', 'Continuous Evil', OPP),
    card('onHero', 'Leprosy', ME),
    card('onSoul', 'Consumed by Wants', OPP, { zone: 'land-of-bondage' }),
    card('class', 'The Overseer', OPP),
  ];
  const bright = [
    card('plain', 'Selfish Kinsman', OPP),
    card('weapon', 'Blade of Death', OPP, { equippedTo: 'plain' }),
    card('done', 'Corrupted (Roots)', OPP),
    card('golden', 'Love of Money (CoW AB)', OPP),
    { ...card('down', "Pharaoh's Throne Room [IR]", OPP), faceDown: true },
    card('good', 'Goshen', ME), card('goodPlaced', 'Faithfulness', ME), card('goodClass', 'Jonah (PoC)', ME),
  ];
  const all = theirs.map((c) => c.id);
  const hitBy = (source: TableCard, cards: TableCard[], log = [S, plays(source, 'battle')]) =>
    [...preventsInBattle(log, [source, ...cards], ME).hits].filter(([, h]) => h.result === 'stopped' && h.by === undefined).map(([id]) => id).sort();

  it('Fortresses, placed Enhancements and territory class characters, not only the cards in battle', () => {
    const paul = card('paul', 'Commitment of Paul [RR2]', ME, { zone: 'battle' });
    expect(hitBy(paul, [...theirs, ...bright])).toEqual([...all].sort());
    // Used and discarded, it goes on for the rest of the battle, and no longer.
    const used = { ...paul, zone: 'discard' };
    const log = [S, plays(paul, 'battle'), plays(paul, 'discard', 'battle')];
    expect(hitBy(used, [...theirs, ...bright], log)).toEqual([...all].sort());
    expect(see([used, ...theirs], [...log, did('BATTLE_END', { cards: [] })]).hits).toEqual({});
  });

  it('leaves an active Curse alone: that is neutral', () => {
    const elders = card('elders', 'The Twenty-Four Elders (RoJ AB)', ME, { zone: 'battle' });
    const curse = card('curse', 'Blemished Sacrifice [RR2]', OPP);
    const log = [S, plays(elders, 'battle'), did('SET_NOTE', { cardInstanceId: 'elders', note: 'Negate used', previousNote: '' })];
    expect(hitBy(elders, [...theirs, curse], log)).toEqual([...all].sort());
  });

  it('the good ones', () => {
    const arba = card('arba', 'Arba, Greatest Anakim', ME, { zone: 'battle' });
    const log = [S, plays(arba, 'battle'), did('SET_NOTE', { cardInstanceId: 'arba', note: 'Negate used', previousNote: '' })];
    expect(hitBy(arba, [...theirs, ...bright], log)).toEqual(['good', 'goodClass', 'goodPlaced']);
  });

  it('only those "in battle" when it says so', () => {
    expect(hitBy(card('faith', 'Amazing Faith (GoC)', ME, { zone: 'battle' }), theirs)).toEqual([]);
  });

  it('"Negate characters and Enhancements" reaches what is placed, and no Fortress', () => {
    expect(hitBy(card('b', 'Blessings [RR2]', ME, { zone: 'battle' }), [...theirs, ...bright])).toEqual(['class', 'goodClass', 'goodPlaced', 'onHero', 'onSoul', 'placed']);
  });

  it('The Faithful Followers reach those in territories', () => {
    expect(hitBy(card('ff', 'The Faithful Followers', ME, { zone: 'battle' }), [...theirs, ...bright])).toEqual([...all].sort());
  });

  it('a Fortress that is negated no longer negates', () => {
    const occupied = [card('tower', 'Tower of Thebez', OPP, { at: { x: 0.5, y: 0.5 } }), card('in', 'Sisera, the Commander (Roots)', OPP, { equippedTo: 'tower', brigade: 'Black' })];
    const hero = card('hero', 'Jonathan, son of Shimei', ME, { zone: 'battle' });
    const paul = card('paul', 'Commitment of Paul [RR2]', ME, { zone: 'battle' });
    const fight = (...more: TableCard[]) => preventsInBattle([S, plays(hero, 'battle'), ...more.map((c) => plays(c, 'battle'))], [...occupied, hero, ...more], ME).hits;
    expect(fight().get('hero')).toMatchObject({ result: 'stopped', by: 'tower' });
    expect(fight(paul).get('tower')).toMatchObject({ result: 'stopped' });
    expect(fight(paul).get('hero')).toBeUndefined();
  });

  it('Elizabeth and Chamber of Angels do so without a battle', () => {
    const elizabeth = card('e', 'Elizabeth (GoC)', ME);
    const nativity = card('n', 'Magnifying Multitude (GoC)', ME);
    expect(Object.keys(see([elizabeth, nativity, ...theirs, ...bright]).hits).sort()).toEqual(['class', 'fort', 'onSoul', 'placed']);
  });

  it('Possessing Spirit, once it lies on a good card of the other player', () => {
    const spirit = card('ps', 'Possessing Spirit (GoC)', OPP);
    const cards = [...theirs, ...bright, card('ownGood', 'Goshen', OPP)];
    expect(see([spirit, ...cards]).hits).toEqual({});
    expect(see([{ ...spirit, ownerId: ME, borrowed: true }, ...cards])).toEqual({ on: ['ps: good cards'], hits: { good: 'stopped', goodPlaced: 'stopped', goodClass: 'stopped' } });
  });

  it('Banner of Truth goes on from a Territory', () => {
    const banner = card('banner', 'Banner of Truth (Pi)', ME);
    expect(see([banner, card('false', 'False Dreams (PoC)', OPP), ...theirs]).hits).toEqual({ false: 'stopped' });
  });
});
