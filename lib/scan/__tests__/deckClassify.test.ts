import { describe, it, expect } from 'vitest';
import { CARDS, type CardData } from '@/lib/cards/lookup';
import { matchDetection, type MatchResult } from '../match';
import { getScanIndex } from '../stemIndex';
import { cardKey, isAB } from '../vocab';
import { classifyDeckRead, deckPrinting, deckReadToDetection, legalNear, scanDeckFormat, UNLIMITED_MIN } from '../deckClassify';
import type { DeckRead } from '../deckSchema';

const read = (p: Partial<DeckRead>): DeckRead => ({ title: null, strength: null, toughness: null, type: 'unknown', brigade: null, reference: null, group: 1, position: 1, titleBox: null, confidence: 'high', ...p });
const classify = (r: DeckRead) => classifyDeckRead(r, matchDetection(deckReadToDetection(r), {}));
const legalityOf = (key: string | null) => CARDS.find(x => cardKey(x) === key)!.legality;
const FALLING_AWAY = 'falling away|dominant||evil|#Falling Away (Promo 2018)';

describe('deckReadToDetection', () => {
  it('copies the read fields, nulls the rest and maps the grid', () => {
    const d = deckReadToDetection(read({ title: 'X', strength: '7', toughness: '5', type: 'Hero', brigade: 'Teal', reference: 'John 3:16', group: 2, position: 4, confidence: 'low' }));
    expect(d).toMatchObject({ title: 'X', strength: '7', toughness: '5', type: 'Hero', brigade: 'Teal', reference: 'John 3:16', nickname: null, abilityStart: null, printNumber: null, grid: { row: 4, col: 2 }, orientation: 'upright', confidence: 'low' });
  });
});

describe('classifyDeckRead', () => {
  it('a title-only read of a unique card is matched to a Rotation printing', () => { const c = classify(read({ title: 'Captive Priest' })); expect(c.kind).toBe('matched'); expect(legalityOf(c.key)).toBe('Rotation'); });
  it('null title is unread', () => { const c = classify(read({ title: null })); expect(c.kind).toBe('unread'); expect(c.key).toBeNull(); });
  it('a fanned Lost Soul is a placeholder', () => expect(classify(read({ title: 'Lost Soul', type: 'Lost Soul' })).kind).toBe('lost_soul'));
  it('a Lost Soul with an unmatched reference is a placeholder', () => expect(classify(read({ title: 'Lost Soul', type: 'Lost Soul', reference: 'Obadiah 9:99' })).kind).toBe('lost_soul'));
  it('a Lost Soul with a read reference is matched', () => expect(classify(read({ title: 'Lost Soul', type: 'Lost Soul', reference: 'Ezekiel 34:12' })).kind).toBe('matched'));
  it('Forest Fire by title alone is the Roots card: the only one of the two legal in Limited', () => {
    const c = classify(read({ title: 'Forest Fire', brigade: 'Green/Crimson', type: 'Enhancement' }));
    expect(c.kind).toBe('matched');
    expect(CARDS.find(x => cardKey(x) === c.key)!.name).toBe('Forest Fire (Roots)');
    expect(c.identityCandidates).toBeUndefined();
  });
  it('a tie among several legal cards asks only about the legal ones', () => {
    const c = classify(read({ title: 'Abandonment' }));
    expect(c.kind).toBe('which');
    expect(c.identityCandidates!.length).toBeGreaterThan(1);
    for (const k of c.identityCandidates!) expect(getScanIndex().identities.get(k)!.cards.some(x => x.legality === 'Rotation')).toBe(true);
    expect(legalityOf(c.key)).toBe('Rotation');
  });
  it('a tie with no legal card still asks about all of them', () => {
    const c = classify(read({ title: "Aaron's Rod" }));
    expect(c.kind).toBe('which');
    expect(c.identityCandidates!.length).toBeGreaterThan(1);
  });
  it('Amariah read as Clay is the Roots card', () => { const c = classify(read({ title: 'Amariah, the High Priest', brigade: 'Clay', type: 'Hero' })); expect(c.kind).toBe('matched'); expect(c.key).toMatch(/^Amariah, the High Priest \(Roots\)\|/); });
  it('a low-confidence fuzzy hit is read_as; a sharp one stays matched', () => {
    expect(classify(read({ title: 'Captive Preist', confidence: 'low' })).kind).toBe('read_as');
    expect(classify(read({ title: 'Captive Preist', confidence: 'high' })).kind).toBe('matched');
  });
  it("another game's card is not_found", () => { const c = classify(read({ title: 'Lightning Bolt' })); expect(c.kind).toBe('not_found'); expect(c.key).toBeNull(); });
});

describe('classifyDeckRead edge cases', () => {
  const hand = (p: Partial<MatchResult>): MatchResult => ({ status: 'check', nameReason: 'exact', printingReason: 'none', candidates: [], scores: { matchScore: 0, runnerUpScore: 0, agreeingFields: [] }, ...p });
  it('a type-only Lost Soul with a nickname title and no reference is a placeholder', () => expect(classify(read({ title: 'Wandering Soul', type: 'Lost Soul' })).kind).toBe('lost_soul'));
  it('printing_ambiguous is matched with a key', () => {
    const id = getScanIndex().identities.get(FALLING_AWAY)!;
    const c = classifyDeckRead(read({ title: 'Falling Away' }), hand({ printingReason: 'printing_ambiguous', identityKey: FALLING_AWAY, chosen: { key: cardKey(id.cards[0]) } as MatchResult['chosen'] }));
    expect(c.kind).toBe('matched'); expect(legalityOf(c.key)).toBe('Rotation');
  });
  it('a check result with no identityKey is not_found and does not throw', () => expect(classifyDeckRead(read({ title: 'X' }), hand({ printingReason: 'printing_ambiguous' }))).toEqual({ kind: 'not_found', key: null }));
});

describe('deckPrinting', () => {
  const id = getScanIndex().identities.get(FALLING_AWAY)!;
  const ab = id.cards.find(c => isAB(c) && c.legality === 'Rotation')!;
  const plain = id.cards.find(c => !isAB(c) && c.legality === 'Rotation')!;
  it('fixture has an AB printing listed before a non-AB one', () => expect(id.cards.indexOf(ab)).toBeLessThan(id.cards.indexOf(plain)));
  it('keeps the matcher choice when it is Rotation-legal', () => expect(deckPrinting(FALLING_AWAY, cardKey(ab))).toBe(cardKey(ab)));
  it('else takes the first non-AB Rotation printing', () => expect(deckPrinting(FALLING_AWAY)).toBe(cardKey(id.cards.find(c => !isAB(c) && c.legality === 'Rotation')!)));
  it('ignores a matcher choice that is not Rotation-legal', () => {
    const other = CARDS.find(c => c.legality !== 'Rotation' && getScanIndex().identities.get(FALLING_AWAY)!.cards.every(x => cardKey(x) !== cardKey(c)))!;
    expect(deckPrinting(FALLING_AWAY, cardKey(other))).toBe(cardKey(plain));
  });
});

// Only the title band shows in a deck photo, so the type and brigade the model reports for a low-confidence read are
// guesses: on Tim's 2026-11-10 photo three Rotation Dominants came back as "Enhancement" and matched the old Enhancement.
describe('classifyDeckRead: same name, one Rotation-legal card', () => {
  const nameOf = (key: string | null) => CARDS.find(x => cardKey(x) === key)!.name;
  it('a win on type alone does not pick the card that is not legal', () => {
    const mildew = classify(read({ title: 'Spreading Mildew', type: 'Enhancement', brigade: 'Purple', confidence: 'low' }));
    expect(mildew.kind).toBe('matched');
    expect(nameOf(mildew.key)).toBe('Spreading Mildew [RR2]');
    const gods = classify(read({ title: 'The gods of Egypt', type: 'Enhancement', brigade: 'Black', confidence: 'low' }));
    expect(nameOf(gods.key)).toBe('the gods of Egypt [IR]');
    expect(legalityOf(gods.key)).toBe('Rotation');
  });
  it('a read reference still picks the old card', () => {
    const c = classify(read({ title: 'Spreading Mildew', type: 'Enhancement', reference: 'Leviticus 14:6' }));
    expect(nameOf(c.key)).toBe('Spreading Mildew');
  });
  it('a brigade that agrees still picks the old card', () => {
    const c = classify(read({ title: 'Spreading Mildew', type: 'Enhancement', brigade: 'Gold' }));
    expect(nameOf(c.key)).toBe('Spreading Mildew');
  });
  it('a confident type does not keep the old card: the title band does not show the type', () => {
    const c = classify(read({ title: "Herod's Temple", type: 'Site', confidence: 'high' }));
    expect(nameOf(c.key)).toBe("Herod's Temple (GoC)");
  });
});

// Tim's 2026-11-20 photo: Legion of Angels (GoC) came back as the I starter card. Both are legal, and the starter
// card won only because it has no ability and none was read, which is true of every card in a deck photo.
describe('classifyDeckRead: same name, several Rotation-legal cards', () => {
  const nameOf = (key: string | null) => CARDS.find(x => cardKey(x) === key)!.name;
  const namesOf = (c: { identityCandidates?: string[] }) =>
    (c.identityCandidates ?? []).flatMap(k => getScanIndex().identities.get(k)!.cards.map(x => x.name));
  it('asks which Legion of Angels, with the card that has an ability first', () => {
    for (const r of [
      read({ title: 'Legion of Angels' }),
      read({ title: 'Legion of Angels', type: 'Hero', brigade: 'Silver', strength: '12', toughness: '12', reference: 'Matthew 26:53' }),
    ]) {
      const c = classify(r);
      expect(c.kind).toBe('which');
      expect(nameOf(c.key)).toBe('Legion of Angels (GoC)');
      expect(namesOf(c)).toEqual(expect.arrayContaining(['Legion of Angels', 'Legion of Angels (GoC)']));
      // The picker lists the row's candidates: both cards are in them.
      expect(c.candidates!.map(x => x.name)).toEqual(expect.arrayContaining(['Legion of Angels', 'Legion of Angels (GoC)']));
    }
  });
  it('a card with one legal identity is not asked about', () => {
    const c = classify(read({ title: "Crowd's Choice" }));
    expect(c.kind).toBe('matched');
    expect(c.identityCandidates).toBeUndefined();
  });
  it('a Lost Soul matched by its verse is not asked about', () => {
    expect(classify(read({ title: 'Lost Soul', type: 'Lost Soul', reference: 'Ezekiel 34:12' })).kind).toBe('matched');
  });
  // Jeremiah 22:3 is on both "Foreigner" and "Orphans": a December 2026 read took the first, and the deck held the other.
  it('a verse two Lost Souls share asks which of them', () => {
    const c = classify(read({ title: 'Lost Soul', type: 'Lost Soul', reference: 'Jeremiah 22:3' }));
    expect(c.kind).toBe('which');
    expect(c.identityCandidates).toHaveLength(2);
    expect(namesOf(c).join(' ')).toMatch(/Foreigner.*Orphans|Orphans.*Foreigner/);
  });
});

describe('scanDeckFormat', () => {
  const idx = getScanIndex();
  const limited = (c: CardData) => idx.identityOf(c).cards.some(x => x.legality === 'Rotation');
  const row = (c: CardData, quantity = 1) => ({ card_name: c.name, card_set: c.set, card_img_file: c.imgFile, quantity });
  const legal = CARDS.filter(c => c.legality === 'Rotation').slice(0, 5).map(c => row(c));
  const old = CARDS.filter(c => !limited(c));
  // A printing outside the pool of a card that still has one inside it.
  const oldPrinting = CARDS.find(c => c.legality !== 'Rotation' && limited(c))!;

  it('a deck of Limited cards stays Type 1', () => expect(scanDeckFormat('Type 1', legal)).toBe('Type 1'));
  it('one or two old cards are a Limited deck with a mistake in it', () => {
    expect(scanDeckFormat('Type 1', [...legal, row(old[0]), row(old[1])])).toBe('Type 1');
  });
  it('three cards with no printing in the Limited pool make it Unlimited', () => {
    expect(scanDeckFormat('Type 1', [...legal, row(old[0]), row(old[1]), row(old[2])])).toBe('Unlimited');
    expect(scanDeckFormat('Type 1', [...legal, row(old[0], UNLIMITED_MIN)])).toBe('Unlimited');
  });
  it('an old printing of a card Limited still has does not count', () => {
    expect(scanDeckFormat('Type 1', [...legal, row(oldPrinting, 5)])).toBe('Type 1');
  });
  it('a card the catalog does not know does not count', () => {
    expect(scanDeckFormat('Type 1', [{ card_name: 'Nope', card_set: 'X', card_img_file: 'nope', quantity: 9 }])).toBe('Type 1');
  });
  it('Type 2 has no Unlimited: it is left alone', () => {
    expect(scanDeckFormat('Type 2', [row(old[0], 9)])).toBe('Type 2');
  });
});

describe('legalNear', () => {
  it("offers Crowd's Choice for a misread the matcher's own radius rejects", () => {
    expect(legalNear('Cremus Choice')[0].stem).toBe('crowds choice');
    expect(classify(read({ title: 'Cremus Choice', confidence: 'low' }))).toMatchObject({ kind: 'not_found', key: null, near: [{ stem: 'crowds choice' }] });
  });
  it('offers at most three, nearest first, and nothing for a title unlike any card', () => {
    const near = legalNear("Pharaoh's Spy");
    expect(near.length).toBeLessThanOrEqual(3);
    expect(near.map(n => n.d)).toEqual([...near.map(n => n.d)].sort((a, b) => a - b));
    expect(legalNear('Lightning Bolt Xyzzy Quux')).toEqual([]);
    expect(legalNear('')).toEqual([]);
  });
});
