import { describe, expect, it } from 'vitest';
import { STEP, STONES, newGame, press, step, throwStone, type Game } from '../game';
import { CAMEL_X, behind, newHome, stepHome, throwAhead } from '../home';
import { PRIZES } from '../cards';
import { LEVELS } from '../road';
import { CAROLS, ON_THE_ROAD, gameSounds, homeSounds, type Sound } from '../sound';

const THROW = 300;

/** Everything heard while `act` is done and `seconds` go by. */
function heardFrom(g: Game, act: () => void, seconds: number): Sound[] {
  let { mark } = gameSounds(g, null);
  const all: Sound[] = [];
  act();
  for (let t = 0; t < seconds; t += 2 * STEP) {
    step(g, STEP);
    step(g, STEP);
    const now = gameSounds(g, mark);
    mark = now.mark;
    all.push(...now.sounds);
  }
  return all;
}
const quiet = () => Object.assign(newGame(1), { next: Infinity, cards: [] as Game['cards'], dist: 100 });

describe('the sound of the magi game', () => {
  it.each(Object.entries(CAROLS))('has a chord for every bar of the carol: %s', (_, { tune, chords, bar }) => {
    expect(tune.reduce((sum, [, beats]) => sum + beats, 0)).toBe(chords.length * bar);
  });

  it('has a carol of its own, and a prize, for every level', () => {
    expect(new Set(ON_THE_ROAD).size).toBe(LEVELS.length);
    expect(PRIZES).toHaveLength(LEVELS.length);
  });

  it('is heard once for each thing that happens', () => {
    const jumper = quiet();
    expect(heardFrom(jumper, () => press(jumper), 1)).toEqual(['jump']);
    const thrower = quiet();
    thrower.stones = STONES;
    thrower.hazards = [{ id: 1, kind: 'jars', x: 400, pace: 0, base: 0 }];
    expect(heardFrom(thrower, () => throwStone(thrower), 0.6)).toEqual(['throw', 'knock']);
    const hit = quiet();
    hit.hazards = [{ id: 1, kind: 'rock', x: 150, pace: 0, base: 0 }];
    expect(heardFrom(hit, () => {}, 0.6)).toEqual(['hit']);
    const last = quiet();
    last.men = last.men.slice(0, 1);
    last.hazards = [{ id: 1, kind: 'rock', x: 150, pace: 0, base: 0 }];
    expect(heardFrom(last, () => {}, 0.6)).toEqual(['lost']);
    const caught = quiet();
    caught.cards = [{ x: 130, bottom: 0, card: 'angel' }];
    expect(heardFrom(caught, () => {}, 0.6)).toEqual(['catch']);
  });

  it('is heard for a boost, and for each spear', () => {
    const g = quiet();
    let { mark } = gameSounds(g, null);
    press(g);
    for (let t = 0; t < 0.3; t += STEP) step(g, STEP);
    ({ mark } = gameSounds(g, mark));
    press(g);
    step(g, STEP);
    expect(gameSounds(g, mark).sounds).toEqual(['boost']);
    // The third jump has a sound of its own.
    for (let t = 0; t < 0.1; t += STEP) step(g, STEP);
    ({ mark } = gameSounds(g, mark));
    press(g);
    step(g, STEP);
    expect(gameSounds(g, mark).sounds).toEqual(['boostTwice']);

    const herod = newGame(2);
    herod.next = Infinity;
    herod.cards = [];
    herod.safe = 99;
    expect(heardFrom(herod, () => {}, 3)).toContain('spear');
  });

  it('is heard on the walk home', () => {
    const h = newHome(2);
    let { mark } = homeSounds(h, null);
    const all: Sound[] = [];
    const go = (seconds: number) => {
      for (let t = 0; t < seconds; t += STEP) {
        stepHome(h, STEP);
        const now = homeSounds(h, mark);
        mark = now.mark;
        all.push(...now.sounds);
      }
    };
    throwAhead(h, THROW);
    go(1);
    expect(all).toEqual(['throw', 'knock']);
    go(9);
    h.dist = behind(2);
    h.way = 1;
    go(1.5);
    expect(all.slice(2)).toEqual(['notice', 'hit']);

    all.length = 0;
    Object.assign(h, { phase: 'walking', dist: CAMEL_X - THROW, way: 0, stones: 1, guards: [] });
    throwAhead(h, THROW);
    go(3);
    expect(all).toEqual(['throw', 'camel', 'spit']);
  });
});
