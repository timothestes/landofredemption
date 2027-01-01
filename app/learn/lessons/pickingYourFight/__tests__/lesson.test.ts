import { describe, expect, it } from 'vitest';
import { getAbilitiesForCard } from '@/lib/cards/cardAbilities';
import { PRINTED_NAMESAKES } from '@/app/learn/lessons/lessonAbilityCards';
import { seatCards } from '../../../runner/seatCards';
import { toDeckData } from '../../cards';
import { COURSE } from '../../registry';
import { pickingYourFightLesson as lesson } from '../lesson';

const cards = [...new Set(lesson.seats.flatMap((s) => seatCards(s)))];
const card = (name: string) => cards.find((c) => c.name === name)!;

describe('Picking your fight: its cards', () => {
  // The card data is generated from the Forge, so an edit there can change a
  // number or a word under a line BaboonyTim says.
  it('still have the numbers he compares', () => {
    const numbers = Object.fromEntries([
      'Boaz', 'Ehud, the Benjamite', 'Barak', 'Strength', 'Royal Parade', 'Hands Held Up', "Pharaoh's Butler",
      'Philistine Charioteers', 'No Blacksmiths in Israel', 'Philistine Governors', 'Egyptian Guards', 'Goliath', 'Caleb', 'Aaron', 'Moses',
    ].map((n) => [n, `${card(n).strength}/${card(n).toughness}`]));
    expect(numbers).toEqual({
      Boaz: '6/6', 'Ehud, the Benjamite': '8/5', Barak: '5/4', Strength: '4/4', 'Royal Parade': '3/3', 'Hands Held Up': '3/3', "Pharaoh's Butler": '1/2',
      'Philistine Charioteers': '6/8', 'No Blacksmiths in Israel': '4/2', 'Philistine Governors': '2/4', 'Egyptian Guards': '5/5', Goliath: '12/12',
      Caleb: '8/8', Aaron: '6/5', Moses: '10/10',
    });
  });

  it('still have the brigades and the words the lesson turns on', () => {
    expect(card('Boaz').brigade).toMatch(/Gold.*Purple/);
    for (const n of ['Jephthah, the Rash', 'Ehud, the Benjamite', 'Barak', 'Strength']) expect(card(n).brigade, n).toMatch(/Gold/);
    expect(card('Royal Parade').brigade).toBe('Purple');
    for (const n of ['Hands Held Up', 'Caleb', 'Aaron', 'Moses']) expect(card(n).brigade, n).toBe('White');
    // The Butler has to be able to play both.
    for (const n of ['Egyptian Spears', 'No Straw!']) expect(card(n).brigade, n).toBe(card("Pharaoh's Butler").brigade);
    expect(card('No Blacksmiths in Israel').brigade).toBe(card('Philistine Charioteers').brigade);
    expect(card('Egyptian Spears').ability).toBe('Discard the top card of a deck to withdraw a hero in battle.');
    expect(card('Egyptian Guards').ability).toBe('Withdraw all gold Heroes in battle.');
    expect(card('No Straw!').ability).toBe('Topdeck all heroes in battle.');
    expect(card('Ehud, the Benjamite').ability).toBe('Choose an Evil Character to block.');
    expect(card('Barak').ability).toMatch(/^May band to opponent.s hero\.$/);
    // Charioteers protect themselves only while an evil weapon is in battle, and neither deck has one.
    for (const n of ['Boaz', 'Strength', 'Royal Parade', 'Hands Held Up', 'Philistine Governors', 'Goliath', 'Caleb', 'Moses']) {
      expect(card(n).ability, n).toBe('');
    }
  });

  it('have no right-click abilities, and fit the game server', () => {
    for (const c of cards) if (c.type !== 'Dominant' && !PRINTED_NAMESAKES.includes(c.name)) expect(getAbilitiesForCard(c.name), c.name).toEqual([]);
    for (const s of lesson.seats) expect(JSON.parse(toDeckData(s.deck)).length).toBeLessThanOrEqual(40);
  });
});

describe('Picking your fight: its place and steps', () => {
  it('is the eighth lesson, intermediate', () => {
    expect(COURSE[7]).toMatchObject({ lesson, title: 'Picking your fight', level: 'intermediate' });
  });

  it('has unique ids, and two or three lines for a wrong move, each card refused once', () => {
    expect(new Set(lesson.steps.map((s) => s.id)).size).toBe(lesson.steps.length);
    for (const s of lesson.steps) {
      if (s.kind !== 'do') continue;
      expect([2, 3], s.id).toContain(s.notThatOne.length);
      const refused = (s.notThisCard ?? []).map((n) => `${n.card.seat}:${n.card.name}`);
      expect(new Set(refused).size, s.id).toBe(refused.length);
    }
  });

  it('names every character an ability takes out of a battle', () => {
    expect(lesson.steps.filter((s) => s.leavesBattleByAbility).map((s) => [s.id, s.leavesBattleByAbility![0].name])).toEqual([
      ['t2-withdraw', 'Caleb'],
      ['t3-guards-withdraw', 'Ehud, the Benjamite'],
      ['t4-topdeck', 'Moses'],
    ]);
  });
});
