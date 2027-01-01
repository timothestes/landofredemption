// lib/cards/__tests__/cardAbilities.test.ts
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import beginnings from '@/app/learn/lessons/beginnings.generated.json';
import { LESSON_ABILITY_CARDS } from '@/app/learn/lessons/lessonAbilityCards';
import { findCard } from '../lookup';
import {
  CARD_ABILITIES,
  DEFAULT_ABILITY_SOURCE_ZONES,
  SPECIAL_TOKEN_CARDS,
  abilityLabel,
  opponentHalf,
  getAbilitiesForCard,
  resolveTokenCard,
  IMITATE_SOUL_IMAGES as libImitateImages,
  CARD_ABILITIES as libCardAbilities,
  simplifyLostSoulName,
  isNewTestamentLostSoul,
  isCharacterCard,
  isLostSoulCard,
  isHeroCard,
  isDanielCard,
  hasReferenceBook,
  getEffectiveAbilities,
  hasUsableAbilityInZone,
  matchesDeckCard,
  deckCardFilter,
  type CardAbility,
  type DeckCardMatch,
} from '../cardAbilities';

type SearchDeck = Extract<CardAbility, { type: 'search_deck' }>;
import { CARDS } from '../lookup';
import {
  IMITATE_SOUL_IMAGES as serverImitateImages,
  IMITATE_ORIGINAL_IMG,
  isNewTestamentLostSoul as serverIsNewTestamentLostSoul,
  isHeroCard as serverIsHeroCard,
  hasReferenceBook as serverHasReferenceBook,
} from '@/spacetimedb/src/cardAbilities';

describe('CARD_ABILITIES registry', () => {
  // Beginnings, the Forge set the Learn to Play lessons are dealt from, is not
  // in CARDS: its cards are checked against the lessons' own card data.
  const BEGINNINGS_ENTRIES = LESSON_ABILITY_CARDS;

  it('every key resolves to a real card via findCard()', () => {
    const bad: string[] = [];
    for (const identifier of Object.keys(CARD_ABILITIES)) {
      if (BEGINNINGS_ENTRIES.includes(identifier)) continue;
      if (!findCard(identifier)) bad.push(identifier);
    }
    expect(bad).toEqual([]);
  });

  it('keeps each Beginnings entry to a card of that set, with the ability its text gives', () => {
    for (const name of BEGINNINGS_ENTRIES) {
      expect(findCard(name), name).toBeUndefined();
      expect(beginnings.map((c) => c.name), name).toContain(name);
    }
    expect(beginnings.find((c) => c.name === 'Cruel Taskmaster')!.specialAbility).toMatch(/^Discard the top 2 cards of opponent’s deck\./);
    expect(CARD_ABILITIES['Cruel Taskmaster']).toEqual([{ type: 'discard_opponent_deck', position: 'top', count: 2 }]);
    expect(beginnings.find((c) => c.name === 'Samuel')!.specialAbility).toBe('Play a lost soul from opponent’s deck.');
    expect(CARD_ABILITIES['Samuel']).toEqual([
      { type: 'search_opponent_deck', target: 'a Lost Soul', match: [{ types: ['Lost Soul'] }], to: 'land-of-bondage' },
    ]);
  });

  it("labels Samuel's search of the opponent's deck by what it plays", () => {
    expect(abilityLabel(CARD_ABILITIES['Samuel'][0])).toBe("Play a Lost Soul from opponent's deck…");
  });

  it('every card that plays a Lost Soul from a deck offers both decks, from hand when it is a (Star)', () => {
    const offers = ['Play a Lost Soul from your deck…', "Play a Lost Soul from opponent's deck…"];
    const labels = (name: string) => CARD_ABILITIES[name].map(abilityLabel);
    const printed = CARDS.filter(c => /\bplay a Lost Soul (?:or a Hero )?from a deck\b/i.test(c.specialAbility));
    expect(printed.length).toBeGreaterThan(30);
    for (const c of printed) expect(labels(c.name), c.name).toEqual(expect.arrayContaining(offers));
    const fromHand = (name: string) => CARD_ABILITIES[name].filter(a => offers.includes(abilityLabel(a))).map(a => !!a.sourceZones?.includes('hand'));
    expect(fromHand('Amos (PoC)')).toEqual([true, true]);
    // (Star) Topdeck …, then its Hero ability: Play a Lost Soul.
    expect(fromHand('The Comforting Cherubs (GoC)')).toEqual([false, false]);
  });

  it('"from each deck" is one item that goes on to the opponent\'s deck', () => {
    const printed = CARDS.filter(c => /\bplay a Lost Soul from each deck\b/i.test(c.specialAbility));
    expect(printed.length).toBe(4);
    for (const c of printed) {
      const a = CARD_ABILITIES[c.name].find(x => x.type === 'search_deck' && x.each);
      if (a?.type !== 'search_deck') throw new Error(c.name);
      expect(abilityLabel(a)).toBe('Play a Lost Soul from each deck…');
      expect(opponentHalf(a)).toMatchObject({ type: 'search_opponent_deck', to: 'land-of-bondage' });
    }
  });

  it('every card that chooses who blocks or attacks has it in the menu', () => {
    const PRINTED = /\b(?:chooses?|choose one|choosing) (?!who\b|which\b)[^.]{0,60}?\b(?:to (?:block|attack|rescue|oppose)|(?:uses?) (?:to|in))\b/i;
    // Their abilities come later, when the card itself is out of the way.
    const LEFT_OUT = ['Provisions'];
    const printed = CARDS.filter(c => PRINTED.test(c.specialAbility.replace(/\b([ON])\.T\./g, '$1T')) && !LEFT_OUT.includes(c.name));
    const registered = Object.keys(CARD_ABILITIES).filter(n => CARD_ABILITIES[n].some(a => a.type === 'choose_opponent'));
    expect(printed.map(c => c.name).sort()).toEqual(registered.sort());
    for (const c of printed) {
      const a = CARD_ABILITIES[c.name].find(x => x.type === 'choose_opponent');
      if (a?.type !== 'choose_opponent') throw new Error(c.name);
      const word = /\boppose\b/i.test(c.specialAbility) ? 'oppose' : /to block/i.test(c.specialAbility) ? 'block' : 'attack';
      expect(a.to, c.name).toBe(word);
      // Somebody fits.
      const type = a.to === 'attack' ? 'Hero' : 'Evil Character';
      expect(CARDS.some(x => matchesDeckCard(x, a.match.map(m => ({ ...m, types: [type] })))), c.name).toBe(true);
    }
    expect(abilityLabel(CARD_ABILITIES['Daniel, the Treasured'].at(-1)!)).toBe('Choose an Evil Character to block…');
    expect(abilityLabel(CARD_ABILITIES['Snatched Spear'].at(-1)!)).toBe('Choose a human to oppose yours…');
  });

  it('Shepherds of Bethlehem plays, and may negate, a Lost Soul from either deck', () => {
    expect(findCard('Shepherds of Bethlehem (GoC)')!.specialAbility).toMatch(/^You may play and negate a Lost Soul from a deck\./);
    expect(CARD_ABILITIES['Shepherds of Bethlehem (GoC)'].map(abilityLabel)).toEqual([
      'Play (and negate) a Lost Soul from your deck…',
      "Play (and negate) a Lost Soul from opponent's deck…",
    ]);
  });

  it("Covet trades places with a Lost Soul from an opponent's deck", () => {
    // "…you may take a Lost Soul from an opponent's deck to territory to give
    // this card to that player's territory."
    const covet = CARD_ABILITIES['Lost Soul "Covet" [Deuteronomy 5:21]'];
    expect(covet).toEqual([
      { type: 'search_opponent_deck', target: 'a Lost Soul', match: [{ types: ['Lost Soul'] }], to: 'land-of-bondage', exchange: true },
    ]);
    expect(abilityLabel(covet[0])).toBe("Exchange this card with a Lost Soul from opponent's deck…");
  });

  it("Grieve discards a Hero from either player's deck or Reserve", () => {
    const name = 'Lost Soul "Grieve" [I Thessalonians 4:13]';
    expect(findCard(name)!.specialAbility).toContain('discard a Hero from a deck or a Reserve');
    expect(CARD_ABILITIES[name].map(abilityLabel)).toEqual([
      "Discard a Hero from opponent's deck…",
      "Discard a Hero from opponent's Reserve…",
      'Discard a Hero from your deck…',
      'Discard a Hero from your Reserve…',
    ]);
  });

  it('every spawn_token.tokenName resolves via resolveTokenCard()', () => {
    // Real carddata tokens (Proselyte, etc.) resolve via findCard; handcrafted
    // tokens (Harvest Soul, Daniel Soul, etc.) resolve via SPECIAL_TOKEN_CARDS.
    const bad: Array<{ source: string; tokenName: string }> = [];
    for (const [source, abilities] of Object.entries(CARD_ABILITIES)) {
      for (const a of abilities) {
        if (a.type === 'spawn_token' && !resolveTokenCard(a.tokenName)) {
          bad.push({ source, tokenName: a.tokenName });
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('every SPECIAL_TOKEN_CARDS image path resolves to a public/gameplay asset', () => {
    for (const [name, data] of Object.entries(SPECIAL_TOKEN_CARDS)) {
      expect(data.imgFile, `${name} imgFile`).toMatch(/^\/gameplay\/.+\.(png|jpg|jpeg|svg|webp)$/i);
    }
  });

  it('getAbilitiesForCard returns [] for unknown identifiers', () => {
    expect(getAbilitiesForCard('Nonexistent Card')).toEqual([]);
  });

  it('SpacetimeDB duplicate of CARD_ABILITIES stays in sync', async () => {
    const spacetimeCopy = await import('@/spacetimedb/src/cardAbilities');
    expect(spacetimeCopy.CARD_ABILITIES).toEqual(CARD_ABILITIES);
  });

  it('every spawn_token in the registry has metadata in TOKEN_CARD_DATA (server-side)', async () => {
    const { TOKEN_CARD_DATA } = await import('@/spacetimedb/src/cardAbilities');
    const bad: string[] = [];
    for (const abilities of Object.values(CARD_ABILITIES)) {
      for (const a of abilities) {
        if (a.type === 'spawn_token' && !TOKEN_CARD_DATA[a.tokenName]) {
          bad.push(a.tokenName);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('every spawn_token.cyclingTokenNames entry resolves (lib) and has server metadata', async () => {
    // The cycling easter-egg tokens aren't covered by the primary tokenName
    // checks above — verify each cycling name resolves via resolveTokenCard
    // (lib) and exists in TOKEN_CARD_DATA (server) so spawning can't fail.
    const { TOKEN_CARD_DATA } = await import('@/spacetimedb/src/cardAbilities');
    const badLib: string[] = [];
    const badServer: string[] = [];
    for (const abilities of Object.values(CARD_ABILITIES)) {
      for (const a of abilities) {
        if (a.type === 'spawn_token' && a.cyclingTokenNames) {
          for (const name of a.cyclingTokenNames) {
            if (!resolveTokenCard(name)) badLib.push(name);
            if (!TOKEN_CARD_DATA[name]) badServer.push(name);
          }
        }
      }
    }
    expect(badLib, 'unresolved cycling tokens (lib)').toEqual([]);
    expect(badServer, 'cycling tokens missing TOKEN_CARD_DATA (server)').toEqual([]);
  });
});

describe('abilityLabel', () => {
  it('formats singular spawn_token without multiplier', () => {
    expect(abilityLabel({ type: 'spawn_token', tokenName: 'Proselyte Token' }))
      .toBe('Create Proselyte Token');
  });

  it('formats spawn_token with count > 1 using ×N prefix', () => {
    expect(abilityLabel({ type: 'spawn_token', tokenName: 'Violent Possessor Token', count: 2 }))
      .toBe('Create 2× Violent Possessor Token');
  });

  it('formats shuffle_and_draw', () => {
    expect(abilityLabel({ type: 'shuffle_and_draw', shuffleCount: 6, drawCount: 6 }))
      .toBe('Shuffle 6 from hand, draw 6');
  });

  it('formats all_players_shuffle_and_draw', () => {
    expect(abilityLabel({ type: 'all_players_shuffle_and_draw', shuffleCount: 6, drawCount: 6 }))
      .toBe('All players shuffle 6 from hand, draw 6');
  });

  it('formats reveal_own_deck for top position', () => {
    expect(abilityLabel({ type: 'reveal_own_deck', position: 'top', count: 6 }))
      .toBe('Reveal top 6 cards of deck');
  });

  it('formats reveal_own_deck for random position', () => {
    expect(abilityLabel({ type: 'reveal_own_deck', position: 'random', count: 3 }))
      .toBe('Reveal 3 random cards of deck');
  });

  it('formats reveal_own_deck singular', () => {
    expect(abilityLabel({ type: 'reveal_own_deck', position: 'bottom', count: 1 }))
      .toBe('Reveal bottom 1 card of deck');
  });

  it('uses explicit label for custom abilities', () => {
    expect(abilityLabel({ type: 'custom', reducerName: 'foo', label: 'Do Thing' }))
      .toBe('Do Thing');
  });

  it('formats discard_opponent_deck for top position singular', () => {
    expect(abilityLabel({ type: 'discard_opponent_deck', position: 'top', count: 1 }))
      .toBe("Discard top 1 card of opponent's deck");
  });

  it('formats discard_opponent_deck for top position plural', () => {
    expect(abilityLabel({ type: 'discard_opponent_deck', position: 'top', count: 3 }))
      .toBe("Discard top 3 cards of opponent's deck");
  });

  it('formats discard_opponent_deck for bottom position', () => {
    expect(abilityLabel({ type: 'discard_opponent_deck', position: 'bottom', count: 2 }))
      .toBe("Discard bottom 2 cards of opponent's deck");
  });

  it('formats discard_opponent_deck for random position', () => {
    expect(abilityLabel({ type: 'discard_opponent_deck', position: 'random', count: 4 }))
      .toBe("Discard 4 random cards of opponent's deck");
  });

  it('formats discard_characters_from_reserve for self', () => {
    expect(abilityLabel({ type: 'discard_characters_from_reserve', target: 'self' }))
      .toBe('Discard all characters from your Reserve');
  });

  it('formats discard_characters_from_reserve for opponent', () => {
    expect(abilityLabel({ type: 'discard_characters_from_reserve', target: 'opponent' }))
      .toBe("Discard all characters from opponent's Reserve");
  });
});

describe('isCharacterCard', () => {
  it('recognizes Heroes and Evil Characters (incl. combos and tokens)', () => {
    expect(isCharacterCard({ type: 'Hero' })).toBe(true);
    expect(isCharacterCard({ type: 'Evil Character' })).toBe(true);
    expect(isCharacterCard({ type: 'Hero/Evil Character' })).toBe(true);
    expect(isCharacterCard({ cardType: 'Hero Token' })).toBe(true);
    expect(isCharacterCard({ cardType: 'Evil Character Token' })).toBe(true);
  });

  it('rejects non-characters and empty input', () => {
    expect(isCharacterCard({ type: 'Artifact' })).toBe(false);
    expect(isCharacterCard({ type: 'Lost Soul' })).toBe(false);
    expect(isCharacterCard({ type: 'Evil Enhancement' })).toBe(false);
    expect(isCharacterCard({ type: '' })).toBe(false);
    expect(isCharacterCard({})).toBe(false);
  });
});

describe('isLostSoulCard', () => {
  it('recognizes Lost Souls via type or cardType', () => {
    expect(isLostSoulCard({ type: 'Lost Soul' })).toBe(true);
    expect(isLostSoulCard({ cardType: 'LS' })).toBe(true);
    expect(isLostSoulCard({ cardType: 'Lost Soul' })).toBe(true);
  });

  it('rejects Dominants that legitimately play to the Land of Redemption', () => {
    // Guardian of Your Souls says "Place this card in your Land of
    // Redemption" but is a Dominant, not a Lost Soul — it must not count
    // toward the redeemed-soul total shown by the LoR badges/HUD.
    for (const name of [
      'Guardian Of Your Souls',
      'Guardian of Your Souls (RoJ)',
      'Guardian of Your Souls [2024 - 1st Place]',
      'Guardian of Your Souls [2024 - National]',
    ]) {
      const card = findCard(name);
      expect(card?.type).toBe('Dominant');
      expect(isLostSoulCard({ type: card?.type })).toBe(false);
    }
  });

  it('rejects other non-Lost-Soul input', () => {
    expect(isLostSoulCard({ type: 'Dominant' })).toBe(false);
    expect(isLostSoulCard({ type: '' })).toBe(false);
    expect(isLostSoulCard({})).toBe(false);
  });
});

describe('isHeroCard', () => {
  it('matches any type containing "hero" (incl. dual-alignment / tokens)', () => {
    expect(isHeroCard({ type: 'Hero' })).toBe(true);
    expect(isHeroCard({ type: 'Hero/Evil Character' })).toBe(true);
    expect(isHeroCard({ cardType: 'Hero Token' })).toBe(true);
    expect(isHeroCard({ cardType: 'Evil Character/Hero' })).toBe(true);
  });

  it('rejects non-Heroes and empty input', () => {
    expect(isHeroCard({ type: 'Evil Character' })).toBe(false);
    expect(isHeroCard({ type: 'Lost Soul' })).toBe(false);
    expect(isHeroCard({ type: 'Good Enhancement' })).toBe(false);
    expect(isHeroCard({ type: '' })).toBe(false);
    expect(isHeroCard({})).toBe(false);
  });

  it('lib and spacetimedb copies behave identically', () => {
    const samples = [
      { type: 'Hero' }, { type: 'Hero/Evil Character' }, { cardType: 'Hero Token' },
      { type: 'Evil Character' }, { type: 'Lost Soul' }, { type: '' }, {},
    ];
    for (const s of samples) {
      expect(serverIsHeroCard(s)).toBe(isHeroCard(s));
    }
  });
});

describe('hasReferenceBook', () => {
  it('matches the leading book of a reference, case- and space-insensitively', () => {
    expect(hasReferenceBook('Genesis 2:7', 'Genesis')).toBe(true);
    expect(hasReferenceBook('  genesis 49:27 ', 'Genesis')).toBe(true);
    expect(hasReferenceBook('Genesis 17:4-5', 'Genesis')).toBe(true);
  });

  it('rejects other books and empty input', () => {
    expect(hasReferenceBook('I Samuel 17:50', 'Genesis')).toBe(false);
    expect(hasReferenceBook('Revelation 12:9', 'Genesis')).toBe(false);
    expect(hasReferenceBook('', 'Genesis')).toBe(false);
    expect(hasReferenceBook('Genesis 1:1', '')).toBe(false);
  });

  it('lib and spacetimedb copies behave identically', () => {
    const samples: Array<[string, string]> = [
      ['Genesis 2:7', 'Genesis'], ['I Samuel 17:50', 'Genesis'], ['', 'Genesis'], ['Genesis 1:1', ''],
    ];
    for (const [ref, book] of samples) {
      expect(serverHasReferenceBook(ref, book)).toBe(hasReferenceBook(ref, book));
    }
  });
});

describe('band_heroes_from_deck — Creation of the World', () => {
  it('is registered on the Patriarchs printing only', () => {
    // "Creation of the World (Roots)" is a different card — blue, "each player
    // may play up to 3 animals, O.T. angels and/or Genesis humans" — so it gets
    // that deck (and Reserve) search, never the band.
    expect(CARD_ABILITIES['Creation of the World'])
      .toEqual([{ type: 'band_heroes_from_deck', referenceBook: 'Genesis' }]);
    expect((CARD_ABILITIES['Creation of the World (Roots)'] ?? []).map(a => a.type)).toEqual(['search_deck', 'search_reserve']);
  });

  it('the referenceBook matches real Genesis Heroes and nothing else', () => {
    // Guards the predicate against a carddata reformat: if references ever stop
    // leading with the book, or the Hero type strings change, this goes red.
    const matches = CARDS.filter(c => isHeroCard(c) && hasReferenceBook(c.reference, 'Genesis'));
    expect(matches.length).toBeGreaterThan(50);
    expect(matches.some(c => c.name === 'Adam')).toBe(true);
    expect(matches.some(c => c.name.startsWith('Melchizedek'))).toBe(true);
    expect(matches.every(c => c.reference.toLowerCase().startsWith('genesis'))).toBe(true);
    // The card itself is a Good Enhancement, so it can never band itself.
    expect(matches.some(c => c.name === 'Creation of the World')).toBe(false);
  });

  it('labels the menu item with the book it pulls', () => {
    expect(abilityLabel({ type: 'band_heroes_from_deck', referenceBook: 'Genesis' }))
      .toBe('Band all Genesis Heroes from deck into battle');
  });
});

describe('resurrect_heroes registration', () => {
  it('both cards are registered with the resurrect_heroes ability', () => {
    // Its "take a good Gospel Fortress from deck" half is appended after.
    expect(libCardAbilities['Emptying the Tombs (GoC)'][0]).toEqual({ type: 'resurrect_heroes' });
    expect(libCardAbilities['Redemption [2025 - National]'][0]).toEqual({ type: 'resurrect_heroes' });
  });

  it('labels the ability', () => {
    expect(abilityLabel({ type: 'resurrect_heroes' })).toBe('Resurrect Heroes…');
  });

  const resurrects = (name: string) => CARD_ABILITIES[name].filter((a) => a.type === 'resurrect_heroes');
  const finds = (name: string, card: string) => resurrects(name).some((a) => !a.only || matchesDeckCard(findCard(card)!, a.only.match));

  it('says what it costs and whose pile it takes from', () => {
    const label = (name: string) => resurrects(name).map(abilityLabel);
    expect(label('Convincing Miracle (GoC)')).toEqual(['Resurrect a N.T. human Hero…']);
    expect(label('Philistine Outpost (I/J+)')).toEqual(['Discard this card to resurrect an evil Philistine…']);
    expect(label("Pharaoh's Cupbearer [IR]")).toEqual(['Banish this card to resurrect a Genesis Egyptian…']);
    expect(label('Valley of Dry Bones (PoC)')).toEqual(['Resurrect a Hero from each player…']);
    expect(label('Raised to Life')).toEqual(['Resurrect a Hero from your discard pile…']);
    expect(label('Unbound [RR2]')).toEqual(['Resurrect a Hero…', 'Resurrect 3 Daniel Heroes…']);
  });

  it('a (Star) works from hand, what a card does in play does not', () => {
    const fromHand = (name: string) => resurrects(name).map((a) => (a.sourceZones ?? DEFAULT_ABILITY_SOURCE_ZONES).includes('hand'));
    for (const c of CARDS) {
      if (/^(STAR:|\(Star\)) Resurrect/i.test(c.specialAbility)) expect(fromHand(c.name), c.name).toEqual([true]);
    }
    for (const name of ['Talitha Kum! (GoC)', "Leah, Weary-Eyed / Leah, God's Choice (LoC)", 'Sign of Jonah']) expect(fromHand(name), name).toEqual([false]);
  });

  it('finds the cards the text names', () => {
    expect(finds('Convincing Miracle (GoC)', 'Peter (EC)')).toBe(true);
    expect(finds('Convincing Miracle (GoC)', 'Michael, the Archangel (RoJ)')).toBe(false);
    expect(finds('Corrupted Temple', "Solomon's Temple (RoA)")).toBe(true);
    expect(finds('Disciples of the Pharisees (GoC)', 'Proud Pharisee (GoC)')).toBe(true);
    expect(finds('Disciples of the Pharisees (GoC)', 'Simon the Host (GoC)')).toBe(false);
    expect(finds("High Priest's Palace (GoC)", 'Captain of the Guard (GoC)')).toBe(true);
    expect(finds('Matthan, the Defender / Matthan, the Denigrated (LoC)', 'Ezra, Favored by God (LoC)')).toBe(true);
    expect(finds('Syntyche (PC)', 'The Generous Givers')).toBe(true);
    expect(finds('Resurrection of Martyrs [EoT]', 'Michael, the Archangel (RoJ)')).toBe(false);
  });

  it('meek: no special ability, or a meek side', () => {
    const meek = (name: string) => finds('Feast of Atonement (LoC)', name);
    expect(meek('Gideon (J)')).toBe(true);
    expect(meek('Jesse, the Ephrathite / Jesse, the Root (LoC)')).toBe(true);
    expect(meek('Saint Patrick (GoC)')).toBe(true);
    expect(meek('Abraham (CoW)')).toBe(false);
    // Its text only mentions meek cards.
    expect(meek('Nehemiah, the Vigilant (Promo)')).toBe(false);
  });

  it('every filter finds cards', () => {
    for (const [name, list] of Object.entries(CARD_ABILITIES)) {
      for (const a of list) {
        if (a.type !== 'resurrect_heroes') continue;
        for (const m of a.only?.match ?? []) expect(CARDS.some((c) => matchesDeckCard(c, [m])), `${name}: ${a.only!.target}`).toBe(true);
      }
    }
  });

  // Catches a new card: give it an ability, or name it here with the reason.
  const NOT_COVERED: Record<string, string> = {
    'Incurable (PoC)': 'negates them',
    "Slayer's Glee (RoJ)": 'negates them',
    "Slayer's Glee (RoJ AB)": 'negates them',
    'Justice Seekers': 'reacts to being resurrected',
    'Pitch and Gopher Wood': "opens the discard pile for Noah's Ark",
    'Pitch and Gopher Wood (CoW AB)': 'the same',
  };
  it('leaves out no card that says it', () => {
    const missing = CARDS.filter((c) => /\bresurrect/i.test(c.specialAbility) && !(c.name in NOT_COVERED) && !(CARD_ABILITIES[c.name] ?? []).some((a) => a.type === 'resurrect_heroes'));
    expect(missing.map((c) => c.name)).toEqual([]);
  });

  it('narrows Everlasting Beings (RoJ) to your own angels', () => {
    for (const name of ['Everlasting Beings (RoJ)', 'Everlasting Beings (RoJ AB)']) {
      const [ability] = libCardAbilities[name];
      if (ability.type !== 'resurrect_heroes' || !ability.only) throw new Error(`${name} is not narrowed`);
      expect(abilityLabel(ability)).toBe('Resurrect your angels…');

      const { matches } = deckCardFilter(ability.only);
      const angel = findCard('Michael, the Archangel (RoJ)')!;
      expect(matches(angel)).toBe(true);
      expect(matches(findCard('Peter (EC)')!)).toBe(false);
    }
  });
});

describe('Star of Bethlehem', () => {
  it('offers its star and its Dominant ability on both printings', () => {
    for (const name of ['Star of Bethlehem (GoC)', 'Star of Bethlehem [Fundraiser]']) {
      expect(CARD_ABILITIES[name].map(abilityLabel)).toEqual(['Draw up to X…', 'Activate stars…']);
      // Only the star can be used before the game, from hand.
      expect(CARD_ABILITIES[name].map((a) => a.sourceZones?.includes('hand') ?? false)).toEqual([true, false]);
    }
  });
});

describe('Concealed Riches (GoC)', () => {
  it('offers one menu item per choice on the card', () => {
    const abilities = CARD_ABILITIES['Concealed Riches (GoC)'];
    expect(abilities.map(abilityLabel)).toEqual([
      'Discard this card to shuffle Reserve into deck',
      'Discard this card to exchange hand with Reserve…',
    ]);
  });
});

describe('take_enhancement_from_reserve registration', () => {
  it('every reserve-pulling Storehouse printing takes an O.T. Enhancement', () => {
    for (const name of ['Storehouse (Promo)', 'Storehouse [IR]', 'Storehouse [Fundraiser]']) {
      expect(libCardAbilities[name]).toEqual([{ type: 'take_enhancement_from_reserve', testament: 'OT' }]);
    }
    // The original Storehouse holds enhancements itself — it doesn't pull from Reserve.
    expect(libCardAbilities['Storehouse']).toBeUndefined();
  });

  it('labels the ability', () => {
    expect(abilityLabel({ type: 'take_enhancement_from_reserve', testament: 'OT' }))
      .toBe('Take an O.T. Enhancement from Reserve…');
    expect(abilityLabel({ type: 'take_enhancement_from_reserve' }))
      .toBe('Take an Enhancement from Reserve…');
  });
});

describe('search_deck — Abraham (CoW) and Joseph, the Dreamer', () => {
  const abraham: SearchDeck = { type: 'search_deck', target: 'a Genesis 12-24 Hero', match: [{ books: ['Genesis'], chapters: [12, 24], types: ['Hero'] }] };
  const joseph: SearchDeck = { type: 'search_deck', target: 'a Genesis 37-50 card', match: [{ books: ['Genesis'], chapters: [37, 50] }] };
  const chapterOf = (ref: string) => Number(ref.match(/^Genesis (\d+)/)?.[1]);

  it('registers both Abraham printings with the Genesis 12-24 Hero search', () => {
    expect(CARD_ABILITIES['Abraham (CoW)']).toEqual([abraham]);
    expect(CARD_ABILITIES['Abraham (CoW AB)']).toEqual([abraham]);
  });

  it("keeps Joseph's (Star) look first and adds the in-play search second", () => {
    const [star, search] = CARD_ABILITIES['Joseph, the Dreamer'];
    expect(star).toMatchObject({ type: 'look_at_own_deck', position: 'bottom', count: 6 });
    expect(star.sourceZones).toContain('hand');
    // "(Hero) You may take…" is the Hero's in-play ability, not a (Star).
    expect(search).toEqual(joseph);
  });

  it('labels the menu item with the printed target', () => {
    expect(abilityLabel(abraham)).toBe('Search deck for a Genesis 12-24 Hero…');
    expect(abilityLabel(joseph)).toBe('Search deck for a Genesis 37-50 card…');
  });

  it('matches on book, inclusive chapter range, and Hero when asked', () => {
    const hero = (reference: string) => ({ type: 'Hero', reference });
    const m = abraham.match;
    expect(matchesDeckCard(hero('Genesis 12:3'), m)).toBe(true);
    expect(matchesDeckCard(hero('Genesis 24:67'), m)).toBe(true);
    expect(matchesDeckCard(hero('Genesis 12:3 (Acts 3:25)'), m)).toBe(true);
    expect(matchesDeckCard(hero('Genesis 11:26'), m)).toBe(false);
    expect(matchesDeckCard(hero('Genesis 25:7'), m)).toBe(false);
    expect(matchesDeckCard(hero('Exodus 12:1'), m)).toBe(false);
    expect(matchesDeckCard(hero(''), m)).toBe(false);
    expect(matchesDeckCard({ type: 'GE', reference: 'Genesis 12:3' }, m)).toBe(false);
    // Joseph takes any card type; multiplayer cards carry cardType, not type.
    const j = joseph.match;
    expect(matchesDeckCard({ type: 'EE', reference: 'Genesis 37:8' }, j)).toBe(true);
    expect(matchesDeckCard({ cardType: 'Fortress', reference: 'Genesis 50:19-21' }, j)).toBe(true);
    expect(matchesDeckCard({ type: 'GE', reference: 'Genesis 3:15' }, j)).toBe(false);
  });

  it('finds the real Genesis 12-24 Heroes and nothing outside the range', () => {
    // Guards against a carddata reformat (references stop leading with
    // "Genesis <chapter>:") silently emptying the search.
    const matches = CARDS.filter(c => matchesDeckCard(c, abraham.match));
    expect(matches.length).toBeGreaterThan(20);
    for (const name of ['Abraham (CoW)', 'Isaac', 'Lot', 'Melchizedek', 'Sarah']) {
      expect(matches.some(c => c.name === name), name).toBe(true);
    }
    for (const c of matches) {
      expect(isHeroCard(c), c.name).toBe(true);
      expect(chapterOf(c.reference), c.name).toBeGreaterThanOrEqual(12);
      expect(chapterOf(c.reference), c.name).toBeLessThanOrEqual(24);
    }
  });

  it('finds Genesis 37-50 cards of every type, Joseph himself included', () => {
    const matches = CARDS.filter(c => matchesDeckCard(c, joseph.match));
    expect(matches.length).toBeGreaterThan(100);
    expect(matches.some(c => c.name === 'Joseph, the Dreamer')).toBe(true);
    expect(new Set(matches.map(c => c.type)).size).toBeGreaterThan(3);
    for (const c of matches) {
      expect(chapterOf(c.reference), c.name).toBeGreaterThanOrEqual(37);
      expect(chapterOf(c.reference), c.name).toBeLessThanOrEqual(50);
    }
  });
});

describe('matchesDeckCard rules', () => {
  const fits = (card: Record<string, string>, m: DeckCardMatch) => matchesDeckCard(card, [m]);

  it('reads each half of a dual type', () => {
    expect(fits({ type: 'Hero/Evil Character' }, { types: ['Evil Character'] })).toBe(true);
    expect(fits({ type: 'GE/EE' }, { types: ['Enhancement'] })).toBe(true);
    expect(fits({ type: 'Hero' }, { types: ['character'] })).toBe(true);
    expect(fits({ type: 'GE' }, { types: ['character'] })).toBe(false);
  });

  it('a Covenant or Curse is also an Enhancement and an Artifact; a City a Fortress and a Site', () => {
    const covenant = { type: 'Covenant', alignment: 'Good', brigade: 'Blue', reference: 'Genesis 28:13' };
    const curse = { type: 'Curse', alignment: 'Evil' };
    const city = { type: 'City', alignment: 'Evil' };
    // Jacob, Follower of God: "a Genesis Enhancement".
    expect(fits(covenant, { books: ['Genesis'], types: ['Enhancement'] })).toBe(true);
    expect(fits(covenant, { types: ['GE'] })).toBe(true);
    expect(fits(covenant, { types: ['Artifact'] })).toBe(true);
    expect(fits(covenant, { types: ['Covenant'] })).toBe(true);
    expect(fits(covenant, { types: ['Enhancement'], alignments: ['good'] })).toBe(true);
    expect(fits(covenant, { types: ['Enhancement'], alignments: ['evil'] })).toBe(false);
    expect(fits(covenant, { types: ['EE'] })).toBe(false);
    expect(fits(curse, { types: ['Enhancement'], alignments: ['evil'] })).toBe(true);
    expect(fits(curse, { types: ['EE'] })).toBe(true);
    expect(fits(curse, { types: ['Artifact'] })).toBe(true);
    expect(fits(curse, { types: ['GE'] })).toBe(false);
    expect(fits(city, { types: ['Fortress'], alignments: ['evil'] })).toBe(true);
    expect(fits(city, { types: ['Site'] })).toBe(true);
    expect(fits(city, { types: ['City'] })).toBe(true);
    // One way only: a plain Artifact is no Covenant, a Fortress no City.
    expect(fits({ type: 'Artifact' }, { types: ['Covenant'] })).toBe(false);
    expect(fits({ type: 'Fortress' }, { types: ['City'] })).toBe(false);
  });

  it('tells generic from unique, and reads a printed strength', () => {
    expect(fits({ identifier: 'Generic, Prophet' }, { generic: true })).toBe(true);
    expect(fits({ identifier: 'Prophet' }, { generic: true })).toBe(false);
    expect(fits({ identifier: 'Generic, Prophet' }, { unique: true })).toBe(false);
    expect(fits({ strength: '10' }, { minStrength: 10 })).toBe(true);
    expect(fits({ strength: '9' }, { minStrength: 10 })).toBe(false);
    // "X", or no strength at all, is not known to be enough.
    expect(fits({ strength: 'X' }, { minStrength: 1 })).toBe(false);
    expect(fits({}, { minStrength: 1 })).toBe(false);
  });

  it('treats a GE/EE card as both good and evil', () => {
    expect(fits({ type: 'GE/EE', alignment: 'Neutral' }, { alignments: ['good'] })).toBe(true);
    expect(fits({ type: 'GE/EE', alignment: 'Neutral' }, { alignments: ['evil'] })).toBe(true);
    expect(fits({ type: 'Dominant', alignment: 'Evil' }, { alignments: ['good'] })).toBe(false);
  });

  it('checks every reference a card cites, and printed testaments', () => {
    expect(fits({ reference: 'Matthew 2:6/Micah 5:2' }, { testament: 'OT' })).toBe(true);
    expect(fits({ reference: 'Matthew 2:6/Micah 5:2' }, { books: ['Micah'] })).toBe(true);
    expect(fits({ reference: 'Old Testament' }, { testament: 'OT' })).toBe(true);
    expect(fits({ reference: 'I Samuel 17:50' }, { books: ['Samuel'] })).toBe(false);
    expect(fits({ reference: 'I Samuel 17:50' }, { books: ['I Samuel'] })).toBe(true);
    expect(fits({ reference: 'Josephus' }, { testament: 'NT' })).toBe(false);
  });

  it('"Good Gold" is one brigade, not two', () => {
    expect(fits({ brigade: 'Good Gold', type: 'GE' }, { singleBrigade: true })).toBe(true);
    expect(fits({ brigade: 'Good Gold', type: 'GE' }, { brigades: ['Gold'] })).toBe(true);
  });

  it('keeps Pale Green apart from Green', () => {
    expect(fits({ brigade: 'Pale Green' }, { brigades: ['Green'] })).toBe(false);
    expect(fits({ brigade: 'Pale Green' }, { brigades: ['Pale Green'] })).toBe(true);
    expect(fits({ brigade: 'Green/Blue' }, { brigades: ['Blue'] })).toBe(true);
  });

  it('reads class from the card index when the game card has none', () => {
    // Multiplayer only carries cardClass for Forge cards.
    const warrior = CARDS.find(c => c.class.split(/[,/]/).map(s => s.trim()).includes('Warrior'))!;
    expect(fits({ cardName: warrior.name, type: warrior.type }, { cardClass: 'Warrior' })).toBe(true);
    expect(fits({ cardName: warrior.name, type: warrior.type, cardClass: '' }, { cardClass: 'Warrior' })).toBe(false);
  });

  it('needs every trait, in identifier or name, ignoring X-counting notes', () => {
    expect(fits({ identifier: 'Canaanite, Giant' }, { traits: ['canaanite', 'giant'] })).toBe(true);
    expect(fits({ identifier: 'Canaanite' }, { traits: ['canaanite', 'giant'] })).toBe(false);
    expect(fits({ cardName: 'Angel at Bethesda', identifier: '' }, { traits: ['angel'] })).toBe(true);
    expect(fits({ identifier: 'Generic, Animal, X = # of your lions' }, { traits: ['lion'] })).toBe(false);
    expect(fits({ identifier: 'Philistine King' }, { traits: ['philistine'] })).toBe(true);
  });

  it('a possessive is not the trait: "Herod\'s Guard" is not a Herod', () => {
    expect(fits({ cardName: "Herod's Guard", identifier: '' }, { traits: ['herod'] })).toBe(false);
    expect(fits({ cardName: "King's Daughter", identifier: '' }, { traits: ['king'] })).toBe(false);
    expect(fits({ cardName: 'Herod Antipas', identifier: '' }, { traits: ['herod'] })).toBe(true);
    expect(fits({ cardName: 'Kings of the East', identifier: '' }, { traits: ['king'] })).toBe(true);
  });

  it('type + alignment must hold on the same half of a dual card', () => {
    // A Seal: its Enhancement half is good, its Evil Character half evil.
    const seal = { type: 'GE/Evil Character', alignment: 'Neutral' };
    expect(fits(seal, { types: ['Enhancement'], alignments: ['evil'] })).toBe(false);
    expect(fits(seal, { types: ['Enhancement'], alignments: ['good'] })).toBe(true);
    expect(fits(seal, { types: ['Evil Character'], alignments: ['evil'] })).toBe(true);
    expect(fits({ type: 'GE/EE', alignment: 'Neutral' }, { types: ['Enhancement'], alignments: ['evil'] })).toBe(true);
    expect(fits({ type: 'Fortress', alignment: 'Good' }, { types: ['Fortress'], alignments: ['good'] })).toBe(true);
  });

  it('single brigade means one brigade at face value', () => {
    expect(fits({ brigade: 'Silver' }, { brigades: ['Silver'], singleBrigade: true })).toBe(true);
    expect(fits({ brigade: 'Silver/Gold' }, { brigades: ['Silver'], singleBrigade: true })).toBe(false);
    expect(fits({ brigade: 'Multi' }, { singleBrigade: true })).toBe(false);
  });

  it('a two-sided card is single brigade when one side has one brigade', () => {
    // "Purple (Clay)": purple on top, clay on the bottom (Matthew the Publican).
    expect(fits({ brigade: 'Purple (Clay)' }, { singleBrigade: true })).toBe(true);
    expect(fits({ brigade: 'Gold (Gold/Red)' }, { singleBrigade: true })).toBe(true);
    expect(fits({ brigade: 'Purple/Red (Purple/Red)' }, { singleBrigade: true })).toBe(false);
    expect(fits({ brigade: 'Blue/Green (Multi)' }, { singleBrigade: true })).toBe(false);
    // The single side must be the brigade asked for: a Seal is not single-brigade orange.
    expect(fits({ brigade: 'Silver (Orange/Pale Green)' }, { brigades: ['Orange'], singleBrigade: true })).toBe(false);
    expect(fits({ brigade: 'Silver (Orange/Pale Green)' }, { brigades: ['Silver'], singleBrigade: true })).toBe(true);
  });

  it('on a card with a type per side, the single-brigade side must be the type asked for', () => {
    // Abandoned: a green/purple good Enhancement and a pale green evil one.
    const abandoned = { type: 'GE/EE', alignment: 'Neutral', brigade: 'Green/Purple (Pale Green)' };
    expect(fits(abandoned, { types: ['Enhancement'], alignments: ['good'], singleBrigade: true })).toBe(false);
    expect(fits(abandoned, { types: ['Enhancement'], alignments: ['evil'], singleBrigade: true })).toBe(true);
    // A Seal: a silver good Enhancement and a two-brigade Evil Character.
    const seal = { type: 'GE/Evil Character', alignment: 'Neutral', brigade: 'Silver (Crimson/Gray)' };
    expect(fits(seal, { types: ['Evil Character'], singleBrigade: true })).toBe(false);
    expect(fits(seal, { types: ['Enhancement'], alignments: ['good'], singleBrigade: true })).toBe(true);
    // Joab, the General: a purple Hero and a brown Evil Character.
    expect(fits({ type: 'Hero/Evil Character', alignment: 'Neutral', brigade: 'Purple (Brown)' }, { types: ['Hero'], singleBrigade: true })).toBe(true);
  });

  it('Life Through Christ finds Matthew the Publican', () => {
    const matthew = CARDS.find(c => c.name === 'Matthew the Publican / Matthew (Levi) (GoC)')!;
    const { match } = getAbilitiesForCard('Life Through Christ').find(a => a.type === 'search_deck') as SearchDeck;
    expect(matchesDeckCard({ cardName: matthew.name, type: matthew.type, brigade: matthew.brigade, reference: matthew.reference, alignment: matthew.alignment, identifier: matthew.identifier }, match)).toBe(true);
  });

  it('a Hero/Evil Character with no sides marked has its good brigades on the Hero and its evil ones on the Evil Character', () => {
    const dual = (brigade: string) => ({ type: 'Hero/Evil Character', alignment: 'Neutral', brigade });
    const hero: DeckCardMatch = { types: ['Hero'], singleBrigade: true };
    const evil: DeckCardMatch = { types: ['Evil Character'], singleBrigade: true };
    // King Saul: a purple Hero and a brown Evil Character.
    expect(fits(dual('Purple/Brown'), hero)).toBe(true);
    expect(fits(dual('Purple/Brown'), evil)).toBe(true);
    // Amaziah: a purple/red Hero and a brown Evil Character.
    expect(fits(dual('Purple/Red/Brown'), hero)).toBe(false);
    expect(fits(dual('Purple/Red/Brown'), evil)).toBe(true);
    // Judas: a purple Hero, and a crimson/orange Evil Character who is no single-brigade orange demon.
    expect(fits(dual('Purple/Crimson/Orange'), hero)).toBe(true);
    expect(fits(dual('Purple/Crimson/Orange'), { ...evil, brigades: ['Orange'] })).toBe(false);
    expect(fits(dual('Purple/Crimson/Orange'), { ...evil, brigades: ['Purple'] })).toBe(false);
    expect(fits(dual('Multi'), hero)).toBe(false);
    // Only a card that is a Hero and an Evil Character: two good brigades on a Hero stay two.
    expect(fits({ type: 'Hero', alignment: 'Good', brigade: 'Purple/Clay' }, hero)).toBe(false);
    expect(fits({ type: 'GE/EE', alignment: 'Neutral', brigade: 'Green/Crimson' }, { types: ['Enhancement'], singleBrigade: true })).toBe(false);
  });

  it('Gold goes to the side with no other brigade, else good when listed first and evil when listed last', () => {
    const dual = (brigade: string) => ({ type: 'Hero/Evil Character', alignment: 'Neutral', brigade });
    const hero: DeckCardMatch = { types: ['Hero'], singleBrigade: true };
    const evil: DeckCardMatch = { types: ['Evil Character'], singleBrigade: true };
    // Zaccheus: a gold Hero and a crimson Evil Character.
    expect(fits(dual('Gold/Crimson'), { ...hero, brigades: ['Gold'] })).toBe(true);
    expect(fits(dual('Gold/Crimson'), { ...evil, brigades: ['Gold'] })).toBe(false);
    // Pharaoh's Daughter: a purple/white Hero and a gold Evil Character.
    expect(fits(dual('Purple/White/Gold'), hero)).toBe(false);
    expect(fits(dual('Purple/White/Gold'), { ...evil, brigades: ['Gold'] })).toBe(true);
    // The Centurions: a gold/red Hero and a gray Evil Character.
    expect(fits(dual('Gold/Red/Gray'), hero)).toBe(false);
    expect(fits(dual('Gold/Red/Gray'), evil)).toBe(true);
    // Slaves in Egypt: a white Hero and a brown/gold Evil Character.
    expect(fits(dual('White/Brown/Gold'), hero)).toBe(true);
    expect(fits(dual('White/Brown/Gold'), evil)).toBe(false);
    // Gold in the middle could be either side, so neither side is read as single.
    expect(fits(dual('White/Gold/Brown'), hero)).toBe(false);
    expect(fits(dual('White/Gold/Brown'), evil)).toBe(false);
  });

  it('Life Through Christ finds the Hero side of Zaccheus, Judas and Nicodemus, not of a Centurion', () => {
    const { match } = getAbilitiesForCard('Life Through Christ').find(a => a.type === 'search_deck') as SearchDeck;
    const found = (name: string) => {
      const c = CARDS.find(card => card.name === name)!;
      return matchesDeckCard({ cardName: c.name, type: c.type, brigade: c.brigade, reference: c.reference, alignment: c.alignment, identifier: c.identifier }, match);
    };
    expect(found('Zaccheus, the Repentant / Zaccheus, Tax Collector (GoC)')).toBe(true);
    expect(found('Judas Iscariot / Judas, the Betrayer (GoC)')).toBe(true);
    expect(found('Nicodemus, the Seeker / Nicodemus, the Teacher (2022 - National)')).toBe(true);
    expect(found('The Centurion at Capernaum / Roman Centurion (GoC)')).toBe(false);
  });

  it('ignores "Holds …" notes, reads curly apostrophes, skips "of the" in names', () => {
    expect(fits({ type: 'Fortress', identifier: 'Holds a Heavenly Temple Artifact' }, { traits: ['heavenly temple'] })).toBe(false);
    expect(fits({ identifier: 'Solomon’s Temple Priest' }, { traits: ["solomon's temple", 'priest'] })).toBe(true);
    expect(fits({ cardName: 'Servants of the King', identifier: '' }, { traits: ['king'] })).toBe(false);
    expect(fits({ cardName: 'Bera, King of Sodom', identifier: '' }, { traits: ['king'] })).toBe(true);
  });

  it('a character titled with the whole name counts as that name', () => {
    expect(fits({ cardName: 'David the Psalmist', type: 'Hero' }, { names: ['David'] })).toBe(true);
    expect(fits({ cardName: 'Moses in Glory', type: 'Hero' }, { names: ['Moses'] })).toBe(true);
    expect(fits({ cardName: 'King Saul (CoW)', type: 'Hero/Evil Character' }, { names: ['Saul'] })).toBe(true);
    expect(fits({ cardName: "David's Tent [K]", type: 'Hero' }, { names: ['David'] })).toBe(false);
    // Not a character: only the exact name or "Name, …".
    expect(fits({ cardName: 'Peace Offering', type: 'GE' }, { names: ['Peace'] })).toBe(false);
  });

  it('unique means not Generic', () => {
    expect(fits({ identifier: 'Generic, Philistine' }, { unique: true })).toBe(false);
    expect(fits({ identifier: 'Philistine King' }, { unique: true })).toBe(true);
  });

  it('a name finds its printings, its titled versions and either half of a dual card', () => {
    expect(fits({ cardName: 'David (Roots)' }, { names: ['David'] })).toBe(true);
    expect(fits({ cardName: 'David, the Shepherd (CoW AB)' }, { names: ['David'] })).toBe(true);
    expect(fits({ cardName: 'Whirlwind / Everlasting Ground' }, { names: ['Whirlwind'] })).toBe(true);
    expect(fits({ cardName: "David's Tent [K]" }, { names: ['David'] })).toBe(false);
    expect(fits({ cardName: 'John the Baptist' }, { names: ['John'] })).toBe(false);
    expect(fits({ cardName: 'Seven Trumpet Sounders' }, { nameIncludes: ['Trumpet'] })).toBe(true);
  });

  it('human follows ORDIR: a character that is not an angel, animal, demon or symbolic', () => {
    const human: DeckCardMatch = { human: true, types: ['character'] };
    expect(fits({ cardName: 'Benjamin, the Young', type: 'Hero', brigade: 'Blue' }, human)).toBe(true);
    // Multi-brigade silver is not automatically an angel.
    expect(fits({ cardName: 'Moses in Glory (GoC)', type: 'Hero', brigade: 'Clay/Silver/White' }, human)).toBe(true);
    // Single-brigade silver Hero: an angel.
    expect(fits({ cardName: 'The Angel of the Winds', type: 'Hero', brigade: 'Silver' }, human)).toBe(false);
    // ORDIR-listed demon with no tag and no orange.
    expect(fits({ cardName: 'Red Dragon (Wa)', type: 'Evil Character', brigade: 'Crimson' }, human)).toBe(false);
    // ORDIR-listed symbolic Hero.
    expect(fits({ cardName: 'Mighty Warrior (L)', type: 'Hero', brigade: 'Red' }, human)).toBe(false);
    // A mixed group tagged "Human, Angel" has both roles (ORDIR), so it is human.
    expect(fits({ cardName: 'Great Multitude (RoJ)', type: 'Hero', brigade: 'Clay/Silver/White' }, human)).toBe(true);
    // Untagged printings of ORDIR-listed demons and symbolic Heroes.
    expect(fits({ cardName: 'Wandering Spirit (Ap)', type: 'Evil Character', brigade: 'Gold' }, human)).toBe(false);
    expect(fits({ cardName: 'Warrior in Training', type: 'Hero', brigade: 'Blue' }, human)).toBe(false);
    // Only characters are human.
    expect(fits({ cardName: 'Faith of Abraham (CoW)', type: 'GE' }, { human: true })).toBe(false);
  });

  it('exceptNames drops a name the broader one would catch', () => {
    // ORDIR's martyr Philip is the disciple, not Philip the Evangelist.
    const philip: DeckCardMatch = { names: ['Philip'], exceptNames: ['Philip the Evangelist'], types: ['Hero'] };
    expect(fits({ cardName: 'Philip (Ap)', type: 'Hero' }, philip)).toBe(true);
    expect(fits({ cardName: 'Philip of Bethsaida / Philip the Pragmatic (GoC)', type: 'Hero' }, philip)).toBe(true);
    expect(fits({ cardName: 'Philip the Evangelist (EC)', type: 'Hero' }, philip)).toBe(false);
  });

  it('"except a Hero" also drops a dual Hero/Evil Character card', () => {
    const notHero: DeckCardMatch = { types: ['character'], exceptTypes: ['Hero'], books: ['Luke'] };
    expect(fits({ cardName: 'Herod Antipas', type: 'Evil Character', reference: 'Luke 23:7' }, notHero)).toBe(true);
    expect(fits({ cardName: 'The Prodigal Son (GoC)', type: 'Hero/Evil Character', reference: 'Luke 15:11-32' }, notHero)).toBe(false);
    expect(fits({ cardName: 'Peter', type: 'Hero', reference: 'Luke 5:8' }, notHero)).toBe(false);
  });

  it('a dual-alignment Dominant (stored Neutral) is both a good and an evil Dominant', () => {
    const crowdsChoice = { cardName: "Crowd's Choice (GoC)", type: 'Dominant', alignment: 'Neutral' };
    expect(fits(crowdsChoice, { alignments: ['good'], types: ['Dominant'] })).toBe(true);
    expect(fits(crowdsChoice, { alignments: ['evil'], types: ['Dominant'] })).toBe(true);
    expect(fits(crowdsChoice, { alignments: ['good'] })).toBe(true);
    // Other neutral cards stay neutral.
    expect(fits({ cardName: 'Bethlehem', type: 'Site', alignment: 'Neutral' }, { alignments: ['good'] })).toBe(false);
  });

  it('any match entry is enough', () => {
    const siteOrGoodFortress: DeckCardMatch[] = [{ types: ['Site'] }, { alignments: ['good'], types: ['Fortress'] }];
    expect(matchesDeckCard({ type: 'Site', alignment: 'Neutral' }, siteOrGoodFortress)).toBe(true);
    expect(matchesDeckCard({ type: 'Fortress', alignment: 'Evil' }, siteOrGoodFortress)).toBe(false);
  });
});

describe('generated search / exchange registry', () => {
  const entries = Object.entries(CARD_ABILITIES).flatMap(([card, list]) =>
    list
      .filter((a): a is Extract<typeof a, { type: 'search_deck' | 'exchange_with_deck' | 'search_reserve' | 'exchange_with_reserve' | 'search_discard' | 'exchange_with_discard' | 'exchange_in_play' }> =>
        a.type === 'search_deck' || a.type === 'exchange_with_deck' || a.type === 'search_reserve' || a.type === 'exchange_with_reserve' || a.type === 'search_discard' || a.type === 'exchange_with_discard' || a.type === 'exchange_in_play')
      .map(a => ({ card, a })));

  it('covers the scanned card pool', () => {
    expect(entries.length).toBeGreaterThan(300);
    expect(entries.filter(e => e.a.type === 'exchange_with_deck').length).toBeGreaterThan(10);
    expect(entries.filter(e => e.a.type === 'search_reserve').length).toBeGreaterThan(200);
    expect(entries.filter(e => e.a.type === 'exchange_with_reserve').length).toBeGreaterThan(10);
    expect(entries.filter(e => e.a.type === 'search_discard').length).toBeGreaterThan(100);
  });

  it('discard pile clauses get the Discard window, after the deck and Reserve items', () => {
    // "Search deck or discard pile for a good Dominant."
    expect(CARD_ABILITIES['The Second Coming'].map(a => a.type)).toEqual(['search_deck', 'search_discard']);
    const secondComing = CARD_ABILITIES['The Second Coming'][1];
    expect(secondComing).toMatchObject({ type: 'search_discard', target: 'a good Dominant' });
    expect(abilityLabel(secondComing)).toBe('Search discard pile for a good Dominant…');
    // "…take a good gold Gospel Enhancement from discard pile or Reserve."
    // The hand-written "reserve the top card of a deck" item stays first.
    expect(CARD_ABILITIES['Bartimaeus (2022 - Regional)'].map(a => a.type)).toEqual(['reserve_opponent_deck', 'search_reserve', 'search_discard']);
    expect(CARD_ABILITIES['Bartimaeus (2022 - Regional)'][2]).toMatchObject({ type: 'search_discard', target: 'a good gold Gospel Enhancement' });
    // The Watchman ("…in deck, territory, discard pile or Reserve") exchanges
    // with each of them, which is not a search.
    expect(CARD_ABILITIES['The Watchman (Promo)'].map(a => a.type)).toEqual(['exchange_with_deck', 'exchange_with_reserve', 'exchange_with_discard', 'exchange_in_play', 'draw_cards']);
  });

  it('Justin Martyr looks in deck, Reserve and discard pile, on both printings', () => {
    for (const name of ['Justin Martyr (RoJ AB)', 'Justin Martyr (RoJ)']) {
      expect(CARD_ABILITIES[name].map(a => a.type), name).toEqual(['search_deck', 'search_reserve', 'search_discard']);
    }
  });

  it('equip clauses carry the printed verb and read that way in the menu', () => {
    // "If blocked by an O.T. character, you may equip a gold weapon from deck."
    const ehud = CARD_ABILITIES['Ehud, the Benjaminite [RR2]'][0];
    expect(ehud).toMatchObject({ type: 'search_deck', target: 'a gold weapon', equip: 'equip' });
    expect(abilityLabel(ehud)).toBe('Equip a gold weapon from deck…');
    // "If blocking, you may equip an evil weapon from Reserve to draw 2."
    const captain = CARD_ABILITIES['Captain of the Chariots (LoC)'][0];
    expect(captain).toMatchObject({ type: 'search_reserve', target: 'an evil weapon', equip: 'equip' });
    expect(abilityLabel(captain)).toBe('Equip an evil weapon from Reserve…');
    // "You may take or equip a black weapon from Reserve."
    const bearer = CARD_ABILITIES['Philistine Armor Bearer (LoC)'].find(a => a.type === 'search_reserve')!;
    expect(bearer).toMatchObject({ target: 'a black weapon', equip: 'take or equip' });
    expect(abilityLabel(bearer)).toBe('Take or equip a black weapon from Reserve…');
    // "You may take an O.T. purple weapon from deck (or equip it to this card)."
    expect(CARD_ABILITIES['Abishai, Chief of Thirty'][0]).toMatchObject({ type: 'search_deck', equip: 'take or equip' });
    // "You may equip an evil weapon from Reserve or take a pale green
    // Enhancement from Reserve": only the weapon is equipped.
    expect(CARD_ABILITIES['The Rabshakeh (LoC)']).toEqual([
      expect.objectContaining({ type: 'search_reserve', target: 'an evil weapon', equip: 'equip' }),
      expect.not.objectContaining({ equip: expect.anything() }),
    ]);
    // A plain take never is.
    expect(CARD_ABILITIES['Baptism of Jesus (GoC)'][0]).not.toHaveProperty('equip');
  });

  it('Reserve clauses get the Reserve window; "deck or Reserve" gets both, deck first', () => {
    const types = (card: string) => CARD_ABILITIES[card].map(a => a.type);
    // "You may take a clay card from Reserve."
    expect(CARD_ABILITIES['Baptism of Jesus (GoC)'][0]).toMatchObject({ type: 'search_reserve', target: 'a clay card' });
    expect(abilityLabel(CARD_ABILITIES['Baptism of Jesus (GoC)'][0])).toBe('Search Reserve for a clay card…');
    // "take a good card from deck or Reserve"
    expect(types("Crowd's Choice (GoC)").filter(t => t === 'search_deck' || t === 'search_reserve'))
      .toEqual(['search_deck', 'search_deck', 'search_reserve', 'search_reserve']);
    // "Exchange this card with a Curse from Reserve."
    const accursed = CARD_ABILITIES['Accursed of God'][0];
    expect(accursed).toMatchObject({ type: 'exchange_with_reserve', target: 'a Curse' });
    expect(abilityLabel(accursed)).toBe('Exchange this card with a Curse from Reserve…');
  });

  it('Storehouse keeps its own Reserve picker, with no generated duplicate', () => {
    for (const name of ['Storehouse (Promo)', 'Storehouse [IR]', 'Storehouse [Fundraiser]']) {
      expect(CARD_ABILITIES[name]?.map(a => a.type)).toEqual(['take_enhancement_from_reserve']);
    }
  });

  it('every filter matches at least one real card', () => {
    // A typo'd trait or name would silently empty the window.
    const dead: string[] = [];
    for (const { card, a } of entries) {
      a.match.forEach((m, i) => {
        if (!CARDS.some(c => matchesDeckCard(c, [m]))) dead.push(`${card} — ${a.target} [${i}]`);
      });
    }
    expect(dead).toEqual([]);
  });

  it('Benjamin, the Young exchanges itself with a son of Jacob', () => {
    const [ex] = CARD_ABILITIES['Benjamin, the Young'];
    expect(ex).toMatchObject({ type: 'exchange_with_deck', target: 'a son of Jacob' });
    expect(abilityLabel(ex)).toBe('Exchange this card with a son of Jacob from deck…');
    const sons = CARDS.filter(c => matchesDeckCard(c, (ex as { match: DeckCardMatch[] }).match));
    expect(sons.some(c => c.name === 'Benjamin, the Young')).toBe(true);
    expect(sons.some(c => c.name.startsWith('Judah'))).toBe(true);
  });

  it('The False Prophet [EoT] takes only an evil card with an underdeck ability', () => {
    const list = CARD_ABILITIES['The False Prophet [EoT]'] as Array<{ type: string; target: string; match: DeckCardMatch[] }>;
    expect(list.map(a => a.type)).toEqual(['search_deck', 'search_reserve']);
    const picks = new Set(CARDS.filter(c => matchesDeckCard(c, list[0].match)).map(c => c.name));
    // Printed "underdeck", and REG's older wording: "place/put under deck",
    // "return to bottom of deck".
    expect(picks.has('Forty Years')).toBe(true); // "Underdeck all characters…"
    expect(picks.has('Angry Travelers')).toBe(true); // "…return the Lost Soul to the bottom of owner's draw pile"
    expect(picks.has("Pharaoh's Magicians")).toBe(true); // "…place at the bottom of draw pile"
    expect(picks.has("Judas' Plot")).toBe(true); // "…place that Dominant under deck"
    // Drawing from the bottom of deck is not an underdeck.
    expect(picks.has('Fire from the Sky')).toBe(false);
    expect(picks.has('Destructive Sin (GoC)')).toBe(false);
    // Protection from underdeck is not an underdeck ability; nor is naming one.
    expect(picks.has('Joab (CoW)')).toBe(false);
    expect(picks.has('The False Prophet [EoT]')).toBe(false);
    // Evil cards with no underdeck at all stay out; good underdeckers too.
    expect(picks.has('Goliath (Promo)')).toBe(false);
    expect(picks.has('Elon')).toBe(false);
    // A game card carries its own text; one without it is read from the index.
    const fp = list[0].match;
    expect(matchesDeckCard({ cardName: 'X', type: 'Evil Character', alignment: 'Evil', specialAbility: 'Underdeck a Hero.' }, fp)).toBe(true);
    expect(matchesDeckCard({ cardName: 'Forty Years', type: 'Dominant', alignment: 'Neutral', specialAbility: '' }, fp)).toBe(true);
    expect(matchesDeckCard({ cardName: 'X', type: 'Evil Character', alignment: 'Evil', specialAbility: 'Negate a Hero.' }, fp)).toBe(false);
  });

  it('human targets and "(or deck if …)" tutors are covered', () => {
    const winds = CARD_ABILITIES['The Angel of the Winds'][0] as { type: string; target: string; match: DeckCardMatch[] };
    expect(winds).toMatchObject({ type: 'exchange_with_deck', target: 'a human Hero' });
    const picks = CARDS.filter(c => matchesDeckCard(c, winds.match));
    expect(picks.some(c => c.name === 'Benjamin, the Young')).toBe(true);
    expect(picks.some(c => c.name.startsWith('The Angel of the Winds'))).toBe(false);
    const eden = CARD_ABILITIES['Covenant of Eden (PoC)'].find(a => a.type === 'search_deck');
    expect(eden).toMatchObject({ target: 'a Genesis human' });
    // "take an O.T. brown card from Reserve (or deck if you control a meek Lost Soul)"
    const absalom = CARD_ABILITIES['Absalom’s Soldiers [RR2]'].find(a => a.type === 'search_deck');
    expect(absalom).toMatchObject({ target: 'an O.T. brown card' });
  });

  it('Angel from the Sun exchanges itself with a martyr (ORDIR) from deck or Reserve', () => {
    for (const name of ['Angel from the Sun (RoJ AB)', 'Angel from the Sun (RoJ)']) {
      const list = CARD_ABILITIES[name].filter(a => a.type !== 'draw_cards') as Array<{ type: string; target: string; match: DeckCardMatch[] }>;
      expect(list.map(a => [a.type, a.target]), name).toEqual([['exchange_with_deck', 'a martyr'], ['exchange_with_reserve', 'a martyr'], ['exchange_in_play', 'a martyr in hand or territory']]);
    }
    const [ex] = CARD_ABILITIES['Angel from the Sun (RoJ)'] as Array<{ match: DeckCardMatch[] }>;
    const picks = new Set(CARDS.filter(c => matchesDeckCard(c, ex.match)).map(c => c.name));
    // Tagged Martyr, or "martyr(s)" in the title.
    expect(picks.has('Polycarp (RoJ)')).toBe(true);
    expect(picks.has('Blessed Martyrs')).toBe(true);
    // Untagged printings ORDIR lists by name.
    expect(picks.has('Stephen (Ap)')).toBe(true);
    expect(picks.has('Peter (I)')).toBe(true);
    expect(picks.has('Timothy (H)')).toBe(true);
    // Not a martyr: Philip the Evangelist; only Heroes are martyrs.
    expect(picks.has('Philip the Evangelist (Ap)')).toBe(false);
    expect(picks.has('Christian Martyr (A)')).toBe(false);
    expect(picks.has('Resurrection of Martyrs (RoJ)')).toBe(false);
  });

  it('Reassuring Angel (EC) exchanges itself for a disciple (ORDIR) from deck', () => {
    const list = CARD_ABILITIES['Reassuring Angel (EC)'] as Array<{ type: string; target: string; match: DeckCardMatch[] }>;
    expect(list.map(a => [a.type, a.target])).toEqual([['exchange_with_deck', 'a Disciple'], ['exchange_with_discard', 'a Disciple'], ['exchange_in_play', 'a Disciple in hand']]);
    expect(abilityLabel(CARD_ABILITIES['Reassuring Angel (EC)'][0])).toBe('Exchange this card with a Disciple from deck…');
    const picks = new Set(CARDS.filter(c => matchesDeckCard(c, list[0].match)).map(c => c.name));
    // Untagged printings of the twelve, and Judas before he turned.
    for (const n of ['Andrew (Ap)', 'Peter (Ap)', 'Thomas (Ap)', 'John (Pr)', 'Matthias (Ap)', 'Judas Iscariot / Judas, the Betrayer (GoC)']) {
      expect(picks.has(n), n).toBe(true);
    }
    // Same first name, not one of the twelve; a disciple in the title is not one either.
    for (const n of ['John the Baptist (Di)', 'John the Forerunner (GoC)', 'James, Leader in Jerusalem', 'Philip the Evangelist (EC)', "Paul's Disciples"]) {
      expect(picks.has(n), n).toBe(false);
    }
  });

  it('every non-human name is a real character printing', async () => {
    const { NON_HUMAN_CHARACTERS } = await import('../nonHumanCharacters');
    const chars = new Set(CARDS.filter(c => /\b(?:Hero|Evil Character)\b/.test(c.type)).map(c => c.name));
    expect([...NON_HUMAN_CHARACTERS].filter(n => !chars.has(n))).toEqual([]);
    expect(NON_HUMAN_CHARACTERS.size).toBeGreaterThan(400);
  });

  it('a hand-written ability keeps its index when a search is appended', () => {
    expect(CARD_ABILITIES['Hope'][0]).toMatchObject({ type: 'look_at_own_deck' });
    expect(CARD_ABILITIES['Hope'][1]).toMatchObject({ type: 'search_deck', target: 'Joy, Peace or The Holy Spirit' });
  });

  it("the app's matcher counts what the generator counted, filter by filter", async () => {
    // The generator carries its own copy of the matching rules; this keeps
    // the two from drifting apart.
    const { DECK_SEARCH_ABILITIES } = await import('../deckSearchAbilities');
    const expected: Record<string, number> = JSON.parse(
      fs.readFileSync(path.join(__dirname, 'fixtures', 'deckSearchCounts.json'), 'utf8'),
    );
    // Printings and a card's deck/Reserve twins share filters: count each
    // distinct filter once over the whole pool.
    const counted = new Map<string, number>();
    const count = (m: DeckCardMatch) => {
      const key = JSON.stringify(m);
      let n = counted.get(key);
      if (n === undefined) {
        n = CARDS.filter(c => matchesDeckCard(c, [m])).length;
        counted.set(key, n);
      }
      return n;
    };
    const actual: Record<string, number> = {};
    for (const [card, list] of Object.entries(DECK_SEARCH_ABILITIES)) {
      list.forEach((a, i) => {
        if (a.type !== 'search_deck' && a.type !== 'search_opponent_deck' && a.type !== 'exchange_with_deck' && a.type !== 'search_reserve' && a.type !== 'exchange_with_reserve' && a.type !== 'search_discard' && a.type !== 'exchange_with_discard' && a.type !== 'exchange_in_play') return;
        a.match.forEach((m, j) => { actual[`${card} #${i}.${j}`] = count(m); });
      });
    }
    expect(actual).toEqual(expected);
  }, 30_000); // a full pass over every card; CI runners are slower than laptops

  it('lib and spacetimedb copies of the generated file are identical', async () => {
    const lib = await import('../deckSearchAbilities');
    const server = await import('@/spacetimedb/src/deckSearchAbilities');
    expect(server.DECK_SEARCH_ABILITIES).toEqual(lib.DECK_SEARCH_ABILITIES);
  });

  it('deckCardFilter labels the window with the printed target', () => {
    const f = deckCardFilter({ target: 'an evil N.T. Fortress', match: [{ alignments: ['evil'], testament: 'NT', types: ['Fortress'] }] });
    expect(f.label).toBe('an evil N.T. Fortress');
    expect(f.matches({ type: 'Fortress', alignment: 'Evil', reference: 'Acts 19:27' })).toBe(true);
    expect(f.matches({ type: 'Fortress', alignment: 'Evil', reference: 'Exodus 1:11' })).toBe(false);
  });
});

describe("Darius' Decree [T2C]", () => {
  it('is registered with self + opponent Reserve discard abilities', () => {
    const abilities = libCardAbilities["Darius' Decree [T2C]"];
    expect(abilities).toEqual([
      { type: 'discard_characters_from_reserve', target: 'self' },
      { type: 'discard_characters_from_reserve', target: 'opponent' },
    ]);
  });
});

describe('IMITATE_SOUL_IMAGES parity + integrity', () => {
  it('lib and spacetimedb copies are identical', () => {
    expect(serverImitateImages).toEqual(libImitateImages);
  });

  it('every key resolves to a real card via findCard', () => {
    for (const cardName of Object.keys(libImitateImages)) {
      expect(findCard(cardName), `findCard(${JSON.stringify(cardName)})`).toBeTruthy();
    }
  });

  it('every value points to an existing file under public/imitate-souls/cards/', () => {
    for (const [cardName, imgPath] of Object.entries(libImitateImages)) {
      const absPath = path.join(process.cwd(), 'public', imgPath);
      expect(
        fs.existsSync(absPath),
        `${cardName} → ${imgPath} (resolved: ${absPath})`,
      ).toBe(true);
    }
  });

  it('both Imitate Lost Soul variants are registered with imitate_lost_soul', () => {
    const a = libCardAbilities['Lost Soul "Imitate" [III John 1:11]'];
    const b = libCardAbilities['Lost Soul "Imitate" [III John 1:11]  [AB - RoJ]'];
    expect(a, 'regular variant registered').toBeDefined();
    expect(b, 'AB variant registered (note literal double space)').toBeDefined();
    expect(a?.[0]?.type).toBe('imitate_lost_soul');
    expect(b?.[0]?.type).toBe('imitate_lost_soul');
  });

  it('IMITATE_ORIGINAL_IMG matches findCard().imgFile for each Imitate variant', () => {
    for (const [cardName, originalImg] of Object.entries(IMITATE_ORIGINAL_IMG)) {
      const card = findCard(cardName);
      expect(card, `findCard(${cardName})`).toBeTruthy();
      expect(card?.imgFile).toBe(originalImg);
    }
  });
});

describe('isNewTestamentLostSoul', () => {
  it('recognizes NT books across various reference formats', () => {
    expect(isNewTestamentLostSoul('Ephesians 5:14')).toBe(true);
    expect(isNewTestamentLostSoul('III John 1:11')).toBe(true);
    expect(isNewTestamentLostSoul('II Timothy 3:6-7')).toBe(true);
    expect(isNewTestamentLostSoul('I Corinthians 1:27')).toBe(true);
    expect(isNewTestamentLostSoul('1 Corinthians 1:27')).toBe(true);
    expect(isNewTestamentLostSoul('Acts 11:18')).toBe(true);
    expect(isNewTestamentLostSoul('Luke 13:25')).toBe(true);
    expect(isNewTestamentLostSoul('Revelation 22:1')).toBe(true);
  });

  it('rejects OT books and empty/unknown input', () => {
    expect(isNewTestamentLostSoul('Genesis 1:1')).toBe(false);
    expect(isNewTestamentLostSoul('Ezekiel 34:12')).toBe(false);
    expect(isNewTestamentLostSoul('Isaiah 6:1')).toBe(false);
    expect(isNewTestamentLostSoul('II Kings 1:1')).toBe(false);
    expect(isNewTestamentLostSoul('1 Samuel 17')).toBe(false);
    expect(isNewTestamentLostSoul('Proverbs 3:34')).toBe(false);
    expect(isNewTestamentLostSoul('')).toBe(false);
    expect(isNewTestamentLostSoul('Unknown Book 1:1')).toBe(false);
  });

  it('every IMITATE_SOUL_IMAGES key resolves to an NT reference', () => {
    for (const cardName of Object.keys(libImitateImages)) {
      const card = findCard(cardName);
      expect(card, `findCard(${cardName})`).toBeTruthy();
      expect(
        isNewTestamentLostSoul(card!.reference),
        `${cardName} reference "${card!.reference}" should be NT`,
      ).toBe(true);
    }
  });

  it('lib and spacetimedb copies behave identically on a sample of references', () => {
    const samples = [
      'Ephesians 5:14', 'III John 1:11', 'I Corinthians 1:27',
      'Genesis 1:1', 'Ezekiel 34:12', 'Isaiah 6:1',
      '', 'Unknown 1:1',
    ];
    for (const ref of samples) {
      expect(serverIsNewTestamentLostSoul(ref), `parity for "${ref}"`).toBe(isNewTestamentLostSoul(ref));
    }
  });
});

describe('simplifyLostSoulName', () => {
  it('extracts the quoted name when present', () => {
    expect(simplifyLostSoulName('Lost Soul "Awake" [Ephesians 5:14 - TPC]')).toBe('Awake');
    expect(simplifyLostSoulName('Lost Soul "Open Hand" [Hebrews 4:13]')).toBe('Open Hand');
  });

  it('falls back to the parenthetical when no quoted name', () => {
    expect(simplifyLostSoulName('Lost Soul Acts 11:18 (NT Only)')).toBe('NT Only');
    expect(simplifyLostSoulName('Lost Soul Matthew 19:26 (First Round Protect)')).toBe('First Round Protect');
  });

  it('strips "Lost Soul " prefix when neither quoted nor parenthetical exists', () => {
    expect(simplifyLostSoulName('Lost Soul Romans 3:23')).toBe('Romans 3:23');
  });
});

describe('hasUsableAbilityInZone', () => {
  it('true for Lost Soul "Harvest" resting in the Land of Redemption', () => {
    // spawn_token has no explicit sourceZones → DEFAULT (which includes LoR).
    expect(hasUsableAbilityInZone({
      cardName: 'Lost Soul "Harvest" [John 4:35]',
      zone: 'land-of-redemption',
    })).toBe(true);
  });

  it('false for the same soul in a pile zone abilities cannot fire from (reserve)', () => {
    expect(hasUsableAbilityInZone({
      cardName: 'Lost Soul "Harvest" [John 4:35]',
      zone: 'reserve',
    })).toBe(false);
  });

  it('false for a card with no registered ability', () => {
    expect(hasUsableAbilityInZone({
      cardName: 'Lost Soul Romans 3:23',
      zone: 'land-of-redemption',
    })).toBe(false);
  });

  it('respects explicit sourceZones (Virgin Birth is usable from hand, not reserve)', () => {
    expect(hasUsableAbilityInZone({ cardName: 'Virgin Birth', zone: 'hand' })).toBe(true);
    expect(hasUsableAbilityInZone({ cardName: 'Virgin Birth', zone: 'reserve' })).toBe(false);
  });

  it('Virgin Birth underdecks itself when a looked-at card is taken', () => {
    const look = getEffectiveAbilities({ cardName: 'Virgin Birth' }).find(a => a.type === 'look_at_own_deck');
    expect(look).toMatchObject({ position: 'top', count: 6, underdeckOnTake: true });
  });

  it('sees inherited abilities from an imitated soul (Imitate → Lawless in LoR)', () => {
    expect(hasUsableAbilityInZone({
      cardName: 'Lost Soul "Imitate" [III John 1:11]',
      imitatingName: 'Lost Soul "Lawless" [Hebrews 12:8]',
      zone: 'land-of-redemption',
    })).toBe(true);
  });
});

describe('cards that discard from a deck', () => {
  const labels = (name: string) => CARD_ABILITIES[name].map(abilityLabel);

  it('opens the piles the text names, and only those', () => {
    expect(labels('Vultures [1 Bird]')).toEqual([
      "Discard a Hero from opponent's deck…",
      'Discard a Hero from your deck…',
    ]);
    expect(labels('Gabriel (Wa)')).toEqual(["Discard an evil Enhancement from opponent's deck…"]);
    expect(labels('Confusion (Roots)')).toEqual([
      "Discard a card from opponent's deck…",
      "Discard a card from opponent's Reserve…",
    ]);
    expect(labels('The Golden Altar [EoT]')[0]).toBe('Discard a card from your deck…');
  });

  it('never offers a Lost Soul for "a card"', () => {
    const [confusion] = CARD_ABILITIES['Confusion'];
    if (confusion.type !== 'discard_from_opponent_pile') throw new Error('wrong ability');
    expect(CARDS.filter((c) => c.type === 'Lost Soul' && matchesDeckCard(c, confusion.match))).toEqual([]);
  });

  it('every filter finds cards', () => {
    for (const [name, list] of Object.entries(CARD_ABILITIES)) {
      for (const a of list) {
        if (a.type !== 'discard_from_own_pile' && a.type !== 'discard_from_opponent_pile') continue;
        for (const m of a.match) expect(CARDS.some((c) => matchesDeckCard(c, [m])), `${name}: ${a.target}`).toBe(true);
      }
    }
  });

  // Catches a new card: give it an ability, or name it here with the reason.
  const NOT_COVERED: Record<string, string> = {
    'Broken Covenant': 'a random card of your own deck: Random > Discard in the deck menu',
    'Broken Covenant (CoW AB)': 'the same',
    'Oppressed and Robbed': 'protects such abilities',
    'Philistine Outpost': 'a lesson has a card of this name with other text',
    'Zipporah': 'a lesson has a card of this name with other text',
    'The Wages of Sin (FoM)': 'takes a card "that has a discard ability" from deck',
    'Wash Basin': 'reveals the cards first, which has its own ability',
  };
  it('leaves out no card that says it', () => {
    // "discard … from / of / in … deck" with no other verb on the way, so not
    // "discard this card to take X from deck".
    const gap = String.raw`(?:(?!\b(?:to|take|play|add|draw|search|activate|return|reserve|reveal)\b).)*?`;
    const SAYS = new RegExp(String.raw`\bdiscards?\b(?! pile)${gap}\b(?:from|of|in)\b${gap}\b(?:decks?|draw piles?)\b|\bsearch any draw pile\b.*\bdiscard it\b`);
    const missing = CARDS.filter((c) => {
      const clauses = (c.specialAbility ?? '').replace(/\b([ON])\.T\./g, '$1T').split(/[.:;]/);
      return clauses.some((s) => SAYS.test(s.toLowerCase())) && !(c.name in NOT_COVERED)
        && !(CARD_ABILITIES[c.name] ?? []).some((a) => /^discard_(from|opponent|top|bottom)/.test(a.type));
    }).map((c) => `${c.name}: ${c.specialAbility}`);
    expect(missing).toEqual([]);
  });
});

describe('player-chosen-count (*_choose) abilities', () => {
  const CHOOSE_TYPES = [
    'look_at_own_deck_choose',
    'reveal_own_deck_choose',
    'look_at_opponent_deck_choose',
    'reveal_opponent_deck_choose',
    'discard_opponent_deck_choose',
  ];
  const chooseEntries = Object.entries(CARD_ABILITIES).flatMap(([name, abilities]) =>
    abilities
      .filter((a) => CHOOSE_TYPES.includes(a.type))
      .map((a) => [name, a] as [string, typeof a & { defaultCount: number; maxCount?: number }]),
  );

  it('covers every card that has one', () => {
    expect(chooseEntries.length).toBeGreaterThan(0);
  });

  // The count prompt seeds itself with defaultCount and clamps to maxCount, so a
  // default above the cap would open the dialog already past its own limit.
  it('never seeds a default above its own cap', () => {
    const bad = chooseEntries
      .filter(([, a]) => a.defaultCount > (a.maxCount ?? Infinity))
      .map(([name, a]) => `${name}: default ${a.defaultCount} > max ${a.maxCount}`);
    expect(bad).toEqual([]);
  });

  it('has a positive, finite cap, or none for a discard without a printed limit', () => {
    const bad = chooseEntries
      .filter(([, a]) => !(a.type === 'discard_opponent_deck_choose' && a.maxCount === undefined))
      .filter(([, a]) => !Number.isInteger(a.maxCount) || a.maxCount! < 1)
      .map(([name, a]) => `${name}: maxCount ${a.maxCount}`);
    expect(bad).toEqual([]);
  });

  it('renders a label ending in an ellipsis, marking it as prompting for input', () => {
    for (const [name, a] of chooseEntries) {
      expect(abilityLabel(a), name).toMatch(/…$/);
    }
  });
});

describe('getEffectiveAbilities', () => {
  it('returns base abilities when not imitating', () => {
    const out = getEffectiveAbilities({
      cardName: 'Lost Soul "Imitate" [III John 1:11]',
      imitatingName: '',
    });
    expect(out).toHaveLength(1);
    expect(out[0]?.type).toBe('imitate_lost_soul');
  });

  it('appends abilities from the imitated soul (Lawless reveal_own_deck)', () => {
    const out = getEffectiveAbilities({
      cardName: 'Lost Soul "Imitate" [III John 1:11]',
      imitatingName: 'Lost Soul "Lawless" [Hebrews 12:8]',
    });
    expect(out).toHaveLength(3);
    expect(out[0]?.type).toBe('imitate_lost_soul');
    expect(out[1]).toEqual({ type: 'reveal_own_deck', position: 'top', count: 6, lostSoulsInPlay: true });
    expect(out[2]).toEqual({ type: 'reveal_opponent_deck', position: 'top', count: 6, lostSoulsInPlay: true });
  });

  it('filters nested imitate_lost_soul so chained imitation does not duplicate the entry', () => {
    const out = getEffectiveAbilities({
      cardName: 'Lost Soul "Imitate" [III John 1:11]',
      imitatingName: 'Lost Soul "Imitate" [III John 1:11]  [AB - RoJ]',
    });
    expect(out).toHaveLength(1);
    expect(out[0]?.type).toBe('imitate_lost_soul');
  });

  it('handles non-Imitate base card (target inheritance still works)', () => {
    // A hypothetical non-Imitate card pretending to imitate Lawless — used to
    // verify the helper doesn't assume the base is the Imitate variant.
    const out = getEffectiveAbilities({
      cardName: 'Three Nails (GoC)',  // has its own three_nails_reset ability
      imitatingName: 'Lost Soul "Lawless" [Hebrews 12:8]',
    });
    expect(out).toHaveLength(3);
    expect(out[0]?.type).toBe('three_nails_reset');
    expect(out[1]?.type).toBe('reveal_own_deck');
    expect(out[2]?.type).toBe('reveal_opponent_deck');
  });
});

describe('star abilities are fireable from hand', () => {
  const STAR_HALF_CARDS = [
    'The Coming Prince',
    'Sign of Jonah',
    'The Thankful Leper (GoC)',
    'The Three Visitors',
  ];

  // These 12 star cards have a registry entry that encodes the card's IN-PLAY
  // clause (EE/EC/GE/HERO/TOP/Artifact), not its STAR clause. Firing them from
  // hand during the pre-game star phase would resolve the wrong ability.
  const IN_PLAY_HALF_CARDS = [
    "Balaam's Prophecy",
    'Destructive Sin (GoC)',
    'Choked Seed (GoC)',
    'Redeeming Branch',
    'Strong Demon (GoC)',
    'Shealtiel, the Heir / Shealtiel, the Exilarch (LoC)',
    'Manna (PoC)',
    'Out of Egypt',
    'Ram, the Exalter / Ram, the Uplifted (LoC)',
    'The Outcasts',
    'Conspiring Herodians (GoC)',
    'Foolish Builder (GoC)',
  ];

  it.each(STAR_HALF_CARDS)('%s can fire from hand', (name) => {
    const abilities = CARD_ABILITIES[name];
    expect(abilities, `${name} missing from registry`).toBeDefined();
    // Generated search/exchange entries encode the card's in-play half (The
    // Three Visitors' "(Hero) exchange this Hero…"), not its STAR. So does Sign of
    // Jonah's "GE: … resurrect a Hero".
    for (const a of abilities.filter(a => !['search_deck', 'exchange_with_deck', 'search_reserve', 'exchange_with_reserve', 'search_discard', 'exchange_with_discard', 'exchange_in_play', 'resurrect_heroes'].includes(a.type))) {
      expect(a.sourceZones ?? DEFAULT_ABILITY_SOURCE_ZONES).toContain('hand');
    }
  });

  it.each(IN_PLAY_HALF_CARDS)('%s stays in-play only', (name) => {
    const abilities = CARD_ABILITIES[name];
    expect(abilities, `${name} missing from registry`).toBeDefined();
    for (const a of abilities) {
      expect(a.sourceZones ?? DEFAULT_ABILITY_SOURCE_ZONES).not.toContain('hand');
    }
  });
});

describe('set_rotation (Two/Three Liner)', () => {
  it('uses the explicit label', () => {
    expect(abilityLabel({ type: 'set_rotation', rotated: true, label: 'Turn Sideways' }))
      .toBe('Turn Sideways');
    expect(abilityLabel({ type: 'set_rotation', rotated: false, label: 'Turn Upright' }))
      .toBe('Turn Upright');
  });

  it.each(['Lost Souls (Two Liner)', 'Lost Souls (Three Liner)'])(
    '%s is Land-of-Bondage only',
    (name) => {
      const abilities = CARD_ABILITIES[name];
      expect(abilities, `${name} missing from registry`).toBeDefined();
      for (const a of abilities) {
        expect(a.sourceZones).toEqual(['land-of-bondage']);
      }
    },
  );
});

describe('lostSoulValue', () => {
  it('counts the Two/Three Liner souls as 2 and everything else as 1', async () => {
    const { lostSoulValue, DOUBLE_VALUE_LOST_SOULS } = await import('../cardAbilities');
    expect(lostSoulValue('Lost Souls (Two Liner)')).toBe(2);
    expect(lostSoulValue('Lost Souls (Three Liner)')).toBe(2);
    expect(lostSoulValue('Lost Soul "Harvest" [John 4:35]')).toBe(1);
    // Every double-value entry must exist in the card data.
    for (const name of DOUBLE_VALUE_LOST_SOULS) {
      expect(findCard(name), `${name} not in CARDS`).toBeDefined();
    }
  });

  it('SpacetimeDB duplicate stays in sync', async () => {
    const lib = await import('../cardAbilities');
    const server = await import('@/spacetimedb/src/cardAbilities');
    expect(server.DOUBLE_VALUE_LOST_SOULS).toEqual(lib.DOUBLE_VALUE_LOST_SOULS);
    for (const name of lib.DOUBLE_VALUE_LOST_SOULS) {
      expect(server.lostSoulValue(name)).toBe(lib.lostSoulValue(name));
    }
  });
});

describe('toggle_top_deck_reveal — The Foretelling Angel (PC)', () => {
  it('is registered on the PC printing only', () => {
    expect(getAbilitiesForCard('The Foretelling Angel (PC)'))
      .toEqual([{ type: 'toggle_top_deck_reveal' }]);
    // The Paragon-era "Foretelling Angel" is a different card (look-at peeks).
    expect(getAbilitiesForCard('Foretelling Angel').some(a => a.type === 'toggle_top_deck_reveal')).toBe(false);
  });

  it('labels the menu item with the printed wording', () => {
    expect(abilityLabel({ type: 'toggle_top_deck_reveal' }))
      .toBe('Play with top card of deck face up');
  });
});

describe('isDanielCard', () => {
  it('matches names containing Daniel, case-insensitively', () => {
    expect(isDanielCard('Daniel (Pr)')).toBe(true);
    expect(isDanielCard('Daniel, the Apocalyptist (PoC)')).toBe(true);
    expect(isDanielCard("Daniel's Guardian")).toBe(true);
    expect(isDanielCard('Faith of Daniel')).toBe(true);
    expect(isDanielCard('Lost Soul "Stubborn" [Daniel 9:6]')).toBe(true);
  });

  it('matches cards whose printed reference cites the book of Daniel', () => {
    expect(isDanielCard('The Final Act', 'Daniel 12:10')).toBe(true);
    expect(isDanielCard('Fiery Furnace', 'Daniel 3:20')).toBe(true);
  });

  it('rejects non-Daniel names/references and empty input', () => {
    // TFA itself cites Daniel 10:6, so only the bare name misses.
    expect(isDanielCard('The Foretelling Angel (PC)')).toBe(false);
    expect(isDanielCard('David (Roots)', 'I Samuel 17:50')).toBe(false);
    expect(isDanielCard('')).toBe(false);
  });
});

describe('redeemedSoulValue / countRedeemedSouls (Land of Redemption count)', () => {
  // Everything a player puts in the Land of Redemption counts at its
  // lostSoulValue — Lost Souls, token souls, rescued captured characters —
  // except Guardian of Your Souls, which places itself there without being
  // a Redeemed Soul.
  it('counts every card at its lostSoulValue: Liners 2, anything else 1', async () => {
    const { redeemedSoulValue } = await import('../cardAbilities');
    expect(redeemedSoulValue({ cardName: 'Lost Soul "Harvest" [John 4:35]' })).toBe(1);
    expect(redeemedSoulValue({ cardName: 'Lost Souls (Two Liner)' })).toBe(2);
    expect(redeemedSoulValue({ cardName: 'Lost Souls (Three Liner)' })).toBe(2);
    expect(redeemedSoulValue({ cardName: 'Harvest Soul Token' })).toBe(1);
    // A rescued captured character is a Redeemed Soul too.
    expect(redeemedSoulValue({ cardName: 'Moses' })).toBe(1);
    expect(redeemedSoulValue({ cardName: 'Goliath' })).toBe(1);
  });

  it('counts Guardian of Your Souls (every printing) as zero', async () => {
    const { redeemedSoulValue } = await import('../cardAbilities');
    const printings = CARDS.filter(c => c.name.toLowerCase().startsWith('guardian of your souls'));
    expect(printings.length).toBeGreaterThanOrEqual(4);
    for (const card of printings) {
      expect(card.type).toBe('Dominant');
      expect(redeemedSoulValue({ cardName: card.name }), card.name).toBe(0);
    }
    // No other card shares the prefix, so the name test excludes only GoYS.
    for (const name of ['Guardian Angel', 'Angel of Your Souls', 'Your Souls']) {
      expect(redeemedSoulValue({ cardName: name }), name).toBe(1);
    }
  });

  it('countRedeemedSouls sums a mixed Land of Redemption', async () => {
    const { countRedeemedSouls } = await import('../cardAbilities');
    expect(countRedeemedSouls([])).toBe(0);
    expect(countRedeemedSouls([
      { cardName: 'Lost Souls (Two Liner)' },          // 2
      { cardName: 'Lost Soul "Harvest" [John 4:35]' }, // 1
      { cardName: 'Moses' },                           // 1 (rescued captive)
      { cardName: 'Guardian Of Your Souls' },          // 0
      { cardName: 'Harvest Soul Token' },              // 1
    ])).toBe(5);
  });

  it('SpacetimeDB duplicate behaves identically (checkAndApplyWin uses it)', async () => {
    const lib = await import('../cardAbilities');
    const server = await import('@/spacetimedb/src/cardAbilities');
    const samples = [
      'Lost Souls (Two Liner)',
      'Lost Souls (Three Liner)',
      'Lost Soul "Harvest" [John 4:35]',
      'Harvest Soul Token',
      'Moses',
      'Goliath',
      'Guardian Of Your Souls',
      'Guardian of Your Souls (RoJ)',
      'Guardian of Your Souls [2024 - 1st Place]',
      'Guardian of Your Souls [2024 - National]',
      'Ark of the Covenant',
    ];
    for (const cardName of samples) {
      expect(server.redeemedSoulValue({ cardName }), `parity for ${cardName}`).toBe(lib.redeemedSoulValue({ cardName }));
    }
  });
});

// A captured human in a Land of Bondage can be surrendered / rescued like a
// Lost Soul; a captured angel, demon or animal cannot.
describe('isHumanCharacter', () => {
  const samples = [
    { cardName: 'Benjamin, the Young', cardType: 'Hero', human: true },
    { cardName: 'Jezebel', cardType: 'Evil Character', human: true },
    { cardName: 'Great Multitude (RoJ)', cardType: 'Hero', human: true },
    { cardName: 'The Angel of the Winds', cardType: 'Hero', human: false },
    { cardName: 'Red Dragon (Wa)', cardType: 'Evil Character', human: false },
    { cardName: 'Wandering Spirit (Ap)', cardType: 'Evil Character', human: false },
    { cardName: 'Lost Soul "Harvest" [John 4:35]', cardType: 'Lost Soul', human: false },
    { cardName: 'Faith of Abraham (CoW)', cardType: 'GE', human: false },
    { cardName: 'Ark of the Covenant', cardType: 'Artifact', human: false },
  ];

  it('is true only for a Hero or Evil Character that ORDIR counts as human', async () => {
    const { isHumanCharacter } = await import('../cardAbilities');
    for (const s of samples) {
      expect(isHumanCharacter(s), s.cardName).toBe(s.human);
    }
  });

  it('SpacetimeDB duplicate behaves identically (the surrender picker and surrender_soul must agree)', async () => {
    const lib = await import('../cardAbilities');
    const server = await import('@/spacetimedb/src/cardAbilities');
    for (const s of samples) {
      expect(server.isHumanCharacter(s), `parity for ${s.cardName}`).toBe(lib.isHumanCharacter(s));
    }
    const { NON_HUMAN_CHARACTERS } = await import('../nonHumanCharacters');
    const serverList = await import('@/spacetimedb/src/nonHumanCharacters');
    expect([...serverList.NON_HUMAN_CHARACTERS]).toEqual([...NON_HUMAN_CHARACTERS]);
  });
});

describe('Samaritan Water Jar spends itself', () => {
  const jar = CARD_ABILITIES['Samaritan Water Jar (GoC)'];
  const samaritan: DeckCardMatch[] = [{ traits: ['samaritan'], types: ['character'] }];

  it('reserves the top 3 and spends the jar', () => {
    expect(jar[0]).toEqual({ type: 'reserve_opponent_deck', position: 'top', count: 3, spendSelf: 'discard_or_reserve_with_samaritan' });
  });

  it('the Samaritan check sees a Samaritan Hero but not Sychar, which only mentions the jar', () => {
    expect(matchesDeckCard(findCard('The Good Samaritan (GoC)')!, samaritan)).toBe(true);
    expect(matchesDeckCard(findCard('Sychar (GoC)')!, samaritan)).toBe(false);
  });
});
