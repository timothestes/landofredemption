import { describe, it, expect } from 'vitest';
import { hasGoodStar, isStarAbilityText, nativityHeroes, starActivations, starPiles, starText, STAR_ABILITY_RE } from '@/lib/cards/starCards';
import { CARDS } from '@/lib/cards/lookup';

describe('isStarAbilityText', () => {
  it('matches both printed star markers', () => {
    expect(isStarAbilityText('(Star) Look at the top card of a deck.')).toBe(true);
    expect(isStarAbilityText('STAR: Look at the top 10 cards of a deck.')).toBe(true);
  });

  it('is anchored — "star" elsewhere in the text does not match', () => {
    expect(isStarAbilityText('At the start of your turn, draw 1.')).toBe(false);
    expect(isStarAbilityText('Band to Aristarchus.')).toBe(false);
    expect(isStarAbilityText('Topdeck a good * card. STAR: not really')).toBe(false);
  });

  it('handles empty and absent text', () => {
    expect(isStarAbilityText('')).toBe(false);
    expect(isStarAbilityText(null)).toBe(false);
    expect(isStarAbilityText(undefined)).toBe(false);
  });

  it('matches exactly the 245 star cards in the pool', () => {
    const matched = CARDS.filter((c) => isStarAbilityText(c.specialAbility));
    expect(matched.length).toBe(245);
  });

  it('has no false negatives — every card whose text mentions a star marker is matched', () => {
    const markerish = CARDS.filter((c) =>
      /(\(star\)|star:)/i.test(c.specialAbility ?? ''),
    );
    for (const c of markerish) {
      expect(isStarAbilityText(c.specialAbility)).toBe(true);
    }
  });

  it('every match begins with a star marker', () => {
    for (const c of CARDS.filter((x) => isStarAbilityText(x.specialAbility))) {
      expect(c.specialAbility).toMatch(STAR_ABILITY_RE);
    }
  });
});

describe('Star of Bethlehem', () => {
  const text = (name: string) => starText(CARDS.find((c) => c.name === name)!.specialAbility);

  it('reads the star alone', () => {
    expect(text('The Magi (GoC)')).toBe('Topdeck a N.T. * card from deck.');
    expect(text('Star of Bethlehem [Fundraiser]')).toBe('Draw up to X.');
    expect(text('Delivered')).toBe('Discard the top card of each opponent’s deck.');
    expect(text("Abraham's Descendant (LoC)")).toBe('Reveal hand: If there is no Hero, take one from deck.');
  });

  it('leaves nothing of the rest of the card in any star', () => {
    for (const c of CARDS.filter((x) => isStarAbilityText(x.specialAbility))) {
      const star = starText(c.specialAbility);
      expect(star, c.name).toMatch(/^[A-Z].*[.a-z)]$/);
      expect(star, c.name).not.toMatch(/[A-Z]{2,}:|\(Hero\)|\([HG]E\)|\(EC\)|\//);
      expect(star.length, c.name).toBeLessThan(110);
    }
  });

  it('knows which of your piles a star needs', () => {
    expect(starPiles('Topdeck a N.T. * card from deck.')).toEqual(['deck']);
    expect(starPiles('Topdeck The Tabernacle or a Temple from deck or Reserve.')).toEqual(['deck', 'reserve']);
    expect(starPiles('Take a Fruit of the Spirit from Reserve or discard pile.')).toEqual(['reserve', 'discard']);
    expect(starPiles('Resurrect a meek blue Hero.')).toEqual(['discard']);
    expect(starPiles('Discard an evil card from a Reserve.')).toEqual([]);
    expect(starPiles('Set aside a Hero from hand for 2 turns. On return, draw 3.')).toEqual([]);
  });

  it('takes good stars only', () => {
    const good = (name: string) => hasGoodStar(CARDS.find((c) => c.name === name)!);
    expect(good('The Magi (GoC)')).toBe(true);
    expect(good('Delivered')).toBe(true);
    expect(good('Massacre of Innocents (GoC)')).toBe(false);
    expect(good("Jacob's Ladder (PoC)")).toBe(false);
  });

  it('counts nativity Heroes in play, six at most', () => {
    const magi = { zone: 'territory', type: 'Hero', identifier: 'Gospel, Nativity', isFlipped: false };
    expect(nativityHeroes([magi, { ...magi, zone: 'hand' }, { ...magi, type: 'GE' }, { ...magi, zone: 'battle' }, { ...magi, identifier: 'Gospel' }])).toBe(2);
    expect(nativityHeroes(Array(8).fill(magi))).toBe(6);
  });
});

describe('starActivations', () => {
  const log = (...entries: [string, bigint][]) => entries.map(([actionType, playerId]) => ({ actionType, playerId }));

  it('counts the uses of this player alone', () => {
    const actions = log(['GAME_STARTED', 1n], ['ACTIVATE_STARS', 1n], ['ACTIVATE_STARS', 2n], ['DRAW', 1n], ['ACTIVATE_STARS', 1n]);
    expect(starActivations(actions, 1n)).toBe(2);
    expect(starActivations(actions, 2n)).toBe(1);
  });

  it('starts again in a rematch, which keeps the log', () => {
    expect(starActivations(log(['GAME_STARTED', 1n], ['ACTIVATE_STARS', 1n], ['REMATCH_STARTED', 1n], ['GAME_STARTED', 2n]), 1n)).toBe(0);
  });
});
