import { describe, expect, it } from 'vitest';
import { getAbilitiesForCard } from '@/lib/cards/cardAbilities';
import { findCard } from '@/lib/cards/lookup';
import { CARD_NAMES } from '../cardNames';
import { ALL_LESSON_CARDS as cards } from '../cards';
import { LESSON_ABILITY_CARDS, PRINTED_NAMESAKES } from '../lessonAbilityCards';
import { PINNED_PRINTINGS } from '../pinnedPrintings';
import { COURSE } from '../registry';
import { SON_OF_GOD, SON_OF_GOD_NEGATE } from '../cards';

// What holds for every teaching card, whichever lessons use it. A lesson's
// own test is about the cards in its decks (see firstBattle/__tests__).

describe('the two printings of Son of God', () => {
  it('are told apart by key, and keep one table name', () => {
    expect(SON_OF_GOD.key).toBe('son-of-god');
    expect(SON_OF_GOD.ability).toBe('Rescue a Lost Soul.');
    expect(SON_OF_GOD_NEGATE.key).toBe('son-of-god-negate');
    expect(SON_OF_GOD_NEGATE.ability).toBe('Negate and rescue a Lost Soul.');
    expect(SON_OF_GOD_NEGATE.name).toBe(SON_OF_GOD.name);
  });
});

describe('the teaching cards', () => {
  // The pull writes exactly the cards on the name list. If these differ, a
  // name was added or removed without running `make pull-beginnings`.
  it('are the cards on the name list, no more and no fewer', () => {
    expect([...new Set(cards.map((c) => c.name))].sort()).toEqual([...new Set<string>(Object.values(CARD_NAMES))].sort());
  });

  // Son of God is printed twice: each lesson deals one of them.
  it('have one card to a name, but for the printings pinned by key', () => {
    for (const name of new Set(cards.map((c) => c.name))) {
      const pinned = PINNED_PRINTINGS.filter((p) => p.title === name).map((p) => p.key).sort();
      const got = cards.filter((c) => c.name === name).map((c) => c.key).sort();
      if (pinned.length > 0) expect(got, name).toEqual(pinned);
      else expect(got, name).toHaveLength(1);
    }
  });

  it("carry each pinned printing's own words", () => {
    for (const p of PINNED_PRINTINGS) expect(cards.find((c) => c.key === p.key)?.ability, p.key).toBe(p.words);
  });

  it('are marked as lesson cards and point at their own image', () => {
    for (const c of cards) {
      expect(c.cardSet).toBe('Lesson');
      // What the pull's cardKey writes: lower-case words and numbers ("gideons-300").
      expect(c.key).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(c.cardImgFile).toBe(`/learn/cards/${c.key}.jpg`);
    }
    expect(new Set(cards.map((c) => c.key)).size).toBe(cards.length);
  });

  it('have types the table understands', () => {
    for (const c of cards) {
      expect(['Hero', 'Evil Character', 'GE', 'EE', 'Dominant', 'Lost Soul', 'Artifact', 'Fortress'], c.name).toContain(c.type);
      expect(['Good', 'Evil', 'Neutral'], c.name).toContain(c.alignment);
    }
  });

  // A teaching card may share its name with a printed card. The play table
  // finds right-click abilities by name, so no such name may have any. The
  // exception is a card of the Beginnings set's own that a lesson has the
  // learner use from its menu: no printed card has its name.
  it('have no right-click abilities registered under their names, but the ones a lesson uses', () => {
    for (const c of cards) {
      if (LESSON_ABILITY_CARDS.includes(c.name)) {
        expect(findCard(c.name), c.name).toBeUndefined();
        expect(getAbilitiesForCard(c.name), c.name).toHaveLength(1);
      } else if (PRINTED_NAMESAKES.includes(c.name)) {
        // The card menu leaves the printed card's ability out for these.
        expect(c.ability, c.name).toBe('');
        expect(getAbilitiesForCard(c.name), c.name).not.toEqual([]);
      } else {
        expect(getAbilitiesForCard(c.name), c.name).toEqual([]);
      }
    }
  });

  // An enhancement may be all ability and no numbers (Sold into Egypt): the
  // table counts blank numbers as 0. A blank one with no ability would be a
  // card left half made.
  it('have numbers on every character and enhancement, and none elsewhere', () => {
    for (const c of cards) {
      const enhancement = c.type === 'GE' || c.type === 'EE';
      const numbered = c.type === 'Hero' || c.type === 'Evil Character' || enhancement;
      const hasNumbers = /^\d+$/.test(c.strength) && /^\d+$/.test(c.toughness);
      const abilityOnly = enhancement && c.strength === '' && c.toughness === '' && c.ability.trim() !== '';
      expect(hasNumbers || abilityOnly, c.name).toBe(numbered);
      expect(c.brigade !== '', c.name).toBe(numbered);
    }
  });

  it('name every Lost Soul so the game server recognises it', () => {
    for (const c of cards) {
      expect(c.name.toLowerCase().includes('lost soul'), c.name).toBe(c.type === 'Lost Soul');
    }
  });
});

// Tim, 2026-12-02: "DON'T USE IMMUNE OR IGNORE, just protect and withdraw."
// The REG reads both as kinds of protect and withdraw, so the course teaches
// only those two words, on its cards and in every lesson.
describe('the course', () => {
  const banned = /\bimmune\b|\bignor(e|es|ed|ing)\b/i;

  it('has no card that says immune or ignore', () => {
    for (const c of cards) expect(c.ability, c.name).not.toMatch(banned);
  });

  it('has no lesson that says immune or ignore', () => {
    for (const entry of COURSE) expect(JSON.stringify(entry), entry.title).not.toMatch(banned);
    // The check reads the lines themselves, not just the outline.
    expect(JSON.stringify(COURSE)).toContain("Sibbechai's protected from giants");
  });
});
