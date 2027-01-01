import { describe, it, expect } from 'vitest';
import { DRAW_ABILITIES as serverDraws } from '@/spacetimedb/src/drawAbilities';
import { CARD_ABILITIES, DEFAULT_ABILITY_SOURCE_ZONES, abilityLabel } from '../cardAbilities';
import { DRAW_ABILITIES } from '../drawAbilities';
import { findCard } from '../lookup';

const labels = (card: string) => DRAW_ABILITIES[card].map(abilityLabel);

describe('draw abilities read from card text', () => {
  it('the two copies are the same, and every card is real and draws', () => {
    expect(serverDraws).toEqual(DRAW_ABILITIES);
    for (const name of Object.keys(DRAW_ABILITIES)) expect(findCard(name)?.specialAbility, name).toMatch(/\bdraws?\b/i);
  });

  it('reads who draws, and how many', () => {
    expect(labels('Foreign Horses (LoC)')).toEqual(['Draw 2']);
    expect(labels('Kindness of Boaz')).toEqual(['Draw 1', 'Draw 2']); // "Draw 1 (or 2 if used by Boaz)"
    expect(labels('Titus (EC)')).toEqual(['Each player draws 1']);
    expect(labels('Without Touching')).toEqual(['Opponent draws 1']);
    expect(labels('Clash with Persia')).toEqual(['Draw 1', 'Opponent draws 1']); // "Its controller must draw 1"
    expect(labels('Duplicity (GoC)')).toEqual(['Each player draws X…']);
  });

  it('caps X at its limit, unless the limit has an exception', () => {
    expect(DRAW_ABILITIES['Duplicity (GoC)']).toEqual([{ type: 'draw_cards', count: 'X', maxCount: 3, who: 'each' }]);
    expect(DRAW_ABILITIES['Life in the Son (GoC)']).toEqual([{ type: 'draw_cards', count: 'X' }]); // "(limit 3 unless played in battle)"
  });

  it('a draw from the bottom of the deck, and one that costs the card', () => {
    expect(DRAW_ABILITIES['Sin and Blasphemy (GoC)']).toEqual([{ type: 'draw_bottom_of_deck', count: 1 }]);
    expect(DRAW_ABILITIES['Denarius (I/J+)']).toEqual([{ type: 'discard_self_and_draw', count: 3 }]);
    // Written by hand for the bottom; the top is added.
    expect(CARD_ABILITIES['High Places (LoC)'].map(abilityLabel)).toEqual(['Draw 1 from bottom of deck', "Exchange your Lost Soul with opponent's Lost Soul…", 'Draw 1']);
  });

  it('only a (Star) draw is used from hand', () => {
    const zones = (card: string) => DRAW_ABILITIES[card][0].sourceZones ?? DEFAULT_ABILITY_SOURCE_ZONES;
    expect(zones('Surreptitious Scheme (GoC)')).toContain('hand');
    expect(zones('Manna (PoC)')).not.toContain('hand'); // "(Star) … (Artifact) You may draw 1"
  });

  it('leaves out cards that only speak of drawing', () => {
    // "If an opponent draws because of …", "negate draw abilities", "if you draw this card"
    for (const card of ['Gad, the Retaliator', 'Goliath (LoC)', 'Lost Soul "Shame" [Jeremiah 3:25 - LR]', 'The god of this World']) {
      expect(DRAW_ABILITIES[card], card).toBeUndefined();
    }
  });
});
