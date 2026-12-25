import { describe, expect, it } from 'vitest';
import { STEP, STONES, newGame, press, step, throwStone, type Game } from '../game';
import { CAMEL_X, THROW, behind, newHome, stepHome, throwAhead } from '../home';
import { CAROLS, along, gameSounds, homeSounds, under, type Sound } from '../sound';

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
  it.each(Object.entries(CAROLS))('has a chord for every bar of the carol: %s', (_, { tune, chords }) => {
    expect(tune.reduce((sum, [, eighths]) => sum + eighths, 0)).toBe(chords.length * 3);
  });

  it('adds only notes that belong to the scale or the chord', () => {
    const { tune, chords } = CAROLS.kings;
    const pitch = (note: number) => ((note % 12) + 12) % 12;
    for (const chord of chords) {
      // Over B7, the one chord with that bass, the D is raised.
      const scale = [0, 2, 3, 5, 7, 8, chord[0] === -17 ? 11 : 10];
      for (const [note] of tune) {
        for (const steps of [-3, -1, 1, 3]) expect(scale).toContain(pitch(along(note, steps, chord)));
        expect(chord.map(pitch)).toContain(pitch(under(note, chord)));
        expect(note - under(note, chord)).toBeGreaterThanOrEqual(3);
      }
    }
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
    throwAhead(h);
    go(1);
    expect(all).toEqual(['throw', 'knock']);
    go(9);
    h.dist = behind(2);
    h.way = 1;
    go(1.5);
    expect(all.slice(2)).toEqual(['notice', 'hit']);

    all.length = 0;
    Object.assign(h, { phase: 'walking', dist: CAMEL_X - THROW, way: 0, stones: 1, guards: [] });
    throwAhead(h);
    go(3);
    expect(all).toEqual(['throw', 'camel', 'spit']);
  });
});
