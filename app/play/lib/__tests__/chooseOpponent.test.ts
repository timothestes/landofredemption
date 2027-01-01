import { describe, expect, it } from 'vitest';
import { CARD_ABILITIES } from '@/lib/cards/cardAbilities';
import { CARDS, findCard } from '@/lib/cards/lookup';
import { chosenSide, opponentsToChoose, type ChooseOpponent } from '../chooseOpponent';
import { FORTRESS_PROTECTIONS } from '../fortressProtection';
import { sentencesOf, type TableCard } from '../tableCard';

const ME = '1';
const THEM = '2';
const card = (name: string, ownerId: string, more: Partial<TableCard> = {}): TableCard => {
  const c = findCard(name);
  if (!c) throw new Error(`no card ${name}`);
  return { id: `${name}:${ownerId}`, img: c.imgFile, zone: 'territory', notes: '', ...c, ownerId, ...more };
};
const abilityOf = (name: string) => CARD_ABILITIES[name].find((a): a is ChooseOpponent => a.type === 'choose_opponent')!;
const chosen = (name: string, cards: TableCard[], attacker = ME, negated: string[] = []) => {
  const source = card(name, ME, { zone: 'battle' });
  const side = chosenSide(abilityOf(name), source, attacker);
  return side && opponentsToChoose(abilityOf(name), source, side, [source, ...cards], (id) => negated.includes(id)).targets.map((c) => c.name);
};

describe('choose opponent', () => {
  const daniel = 'Daniel, the Treasured';
  const herod = 'Herod the Great (GoC)';

  it('takes their Evil Characters in a Territory, and only those', () => {
    expect(chosen(daniel, [
      card(herod, THEM), card(herod, ME), card(daniel, THEM),
      card('Hamor', THEM, { zone: 'hand' }), card('Cassander of Macedon', THEM, { zone: 'battle' }), card('The Loosed Leaders', THEM, { faceDown: true }),
    ])).toEqual([herod]);
  });

  it('goes by who owns a character, not by who has it', () => {
    expect(chosen(daniel, [card(herod, ME, { borrowed: true }), card('Hamor', THEM, { borrowed: true })])).toEqual([herod]);
  });

  it('keeps to what the card asks for', () => {
    const cards = [card('The Loosed Leaders', THEM), card('Hamor', THEM), card(herod, THEM), card(daniel, THEM)];
    expect(chosen('Reuben, the Preeminent', cards)).toEqual(['Hamor']);
    expect(chosen('King Amaziah [RR2]', cards)).toEqual(['Hamor', herod]);
    // "A human to block": a Hero cannot be on that side.
    expect(chosen('Ruth, the Retainer [2026 - National]', cards)).not.toContain(daniel);
  });

  it('is for the other side of the battle', () => {
    expect(chosen(daniel, [card(herod, THEM)], THEM)).toBeNull();
    expect(chosen(herod, [card(daniel, THEM)], ME)).toBeNull();
    expect(chosen(herod, [card(daniel, THEM), card('Hamor', THEM)], THEM)).toEqual([daniel]);
  });

  it('Snatched Spear chooses for whichever side is across', () => {
    const cards = [card(daniel, THEM), card('Hamor', THEM)];
    expect(chosen('Snatched Spear', cards, ME)).toEqual(['Hamor']);
    expect(chosen('Snatched Spear', cards, THEM)).toEqual([daniel]);
  });
});

describe('a Fortress that protects', () => {
  const daniel = 'Daniel, the Treasured';
  const herod = 'Herod the Great (GoC)';
  const wall = 'Wall of Protection (LoC)';

  it('keeps those it protects out of the choice, and only those', () => {
    const cards = [card(herod, THEM), card('Hamor', THEM)];
    expect(chosen(daniel, [...cards, card("Herod's Temple (GoC)", THEM)])).toEqual(['Hamor']);
    expect(chosen(daniel, [...cards, card("Esau's Land", THEM)])).toEqual(['Hamor']);
    expect(chosen(daniel, [...cards, card(wall, THEM)])).toEqual([]);
    expect(chosen(herod, [card(daniel, THEM), card("Noah's Ark (Ark of Salvation)", THEM)], THEM)).toEqual([]);
    expect(chosen(daniel, [...cards, card("Noah's Ark (Ark of Salvation)", THEM)])).toEqual([herod, 'Hamor']);
  });

  it('does not help against a choice when it protects from something else', () => {
    expect(chosen(daniel, [card('Hamor', THEM), card('Jericho (CoW)', THEM)])).toEqual(['Hamor']);
  });

  it('protects its own side only, and from opponents only when it says so', () => {
    expect(chosen(daniel, [card(herod, THEM), card(wall, ME)])).toEqual([herod]);
    // Their Herod, taken by me: my Wall does not stop me, my Temple does ("from harm").
    expect(chosen(daniel, [card(herod, ME, { borrowed: true }), card(wall, ME)])).toEqual([herod]);
    expect(chosen(daniel, [card(herod, ME, { borrowed: true }), card("Herod's Temple (GoC)", ME)])).toEqual([]);
  });

  it('stops working when it is negated or face down', () => {
    const cards = [card('Hamor', THEM), card(wall, THEM)];
    expect(chosen(daniel, cards, ME, [cards[1].id])).toEqual(['Hamor']);
    expect(chosen(daniel, [cards[0], { ...cards[1], faceDown: true }])).toEqual(['Hamor']);
    expect(chosen(daniel, [...cards, card('Satan’s Seat (Roots)', ME)])).toEqual(['Hamor']);
    expect(chosen(daniel, [...cards, card('Jeremiah (TxP)', ME, { zone: 'battle' })])).toEqual(['Hamor']);
    // Not fighting, so not negating; and "on cards in the Field of Battle" is not the Wall.
    expect(chosen(daniel, [...cards, card('Jeremiah (TxP)', ME), card('Coliseum', ME)])).toEqual([]);
    // Only while a Moabite blocks.
    expect(chosen(daniel, [...cards, card('Land of Chemosh', ME)])).toEqual([]);
    expect(chosen(daniel, [...cards, card('Land of Chemosh', ME), card('Valiant Moabites', THEM, { zone: 'battle', specialAbility: '' })])).toEqual(['Hamor']);
  });

  it('stops the whole choice when one that would be sent home is protected', () => {
    const greek = card('Cassander of Macedon', THEM, { zone: 'battle' });
    const realm = card('The Realm of Greece', THEM);
    expect(chosen(daniel, [card('Hamor', THEM), greek, realm])).toEqual(['Hamor']);
    expect(chosen(daniel, [card('Hamor', THEM), greek, realm, card('Hannah', ME, { zone: 'battle' })])).toEqual([]);
  });

  it('protects its contents when it says so', () => {
    const goshen = card('Goshen', THEM, { at: { x: 0.5, y: 0.5 } });
    expect(chosen(herod, [goshen, card(daniel, THEM, { at: { x: 0.5, y: 0.55 } }), card('Hannah', THEM, { at: { x: 0.1, y: 0.1 } })], THEM)).toEqual(['Hannah']);
  });

  it('has no effect on a card that says so', () => {
    expect(chosen('Ehud (Pa)', [card(herod, THEM), card('Wall of Protection', THEM)])).toEqual([herod]);
  });

  it('is listed when it prints a protection that could stop a choice', () => {
    // From discard, capture and the like, or of something other than characters.
    const OTHER = /\bfrom (?:(?:opponents?['’]s? |opponents['’] )?(?:discard|conversion|capture|shuffle|band abilities|withdraw|search|look|being placed)\b)|^protect (?:sites|hand|decks?|your reserve)\b|^while occupied, protect decks|^place .*negate|negates?\b[^.]*\bprotect|protects this card/i;
    const missing = CARDS.filter((c) => /\b(fortress|city)\b/i.test(c.type) && !FORTRESS_PROTECTIONS.has(c.name)
      && sentencesOf(c.specialAbility.replace(/\(?site\)?:? .*?(?=\(?fort)/i, '')).some((s) => /\b(protect|brought into battle)/i.test(s) && !OTHER.test(s.replace(/^.*?(?=protect)/i, (lead) => (/negate|place/i.test(lead) ? lead : '')))));
    // Could be a Hero; this character only; opponent's Heroes from Heroes; an Artifact that protects the Fortress.
    expect(missing.map((c) => c.name).sort()).toEqual(['City of Enoch', 'Judean Garrison (LoC)', 'Philistine Garrison (LoC)', 'The Tabernacle']);
    expect([...FORTRESS_PROTECTIONS.keys()].filter((name) => !findCard(name))).toEqual([]);
  });
});
