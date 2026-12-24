import { describe, expect, it } from 'vitest';
import { HAZARDS, LEGS, STEP, newGame, press, release, step, type Game } from '../game';

/** Plays by a simple rule: jump when a danger on the ground is `lead` seconds away, and hold it. */
function play(g: Game, lead: number, seconds = 90): Game {
  for (let t = 0; t < seconds && g.phase === 'walking'; t += STEP) {
    const due = g.hazards.some((h) => {
      if (h.kind === 'highSpear') return false;
      const away = (h.x - g.dist) / (g.speed + HAZARDS[h.kind].speed);
      return away > 0 && away < lead;
    });
    if (due && g.y === 0) press(g);
    else if (g.vy <= 0) release(g);
    step(g, STEP);
  }
  return g;
}

describe('the three magi game', () => {
  // The spread of leads is how early or late a player can be and still get through.
  it.each([0.22, 0.26, 0.3, 0.34])('can be walked without losing a man, jumping %s s ahead', (lead) => {
    const g = play(newGame(), lead);
    expect(g.phase).toBe('arrived');
    expect(g.fallen).toEqual([]);
  });

  it.each(LEGS.map((_, i) => i))('can be walked from the start of leg %i', (leg) => {
    expect(play(newGame(leg), 0.28).phase).toBe('arrived');
  });

  it('loses one wise man at a time, and ends with the third', () => {
    const g = newGame();
    const counts = new Set<number>();
    for (let t = 0; t < 90 && g.phase === 'walking'; t += STEP) {
      step(g, STEP);
      counts.add(g.men.length);
    }
    expect([...counts]).toEqual([3, 2, 1, 0]);
    expect(g.phase).toBe('lost');
    expect(g.fallen.map((f) => f.gift)).toEqual(['gold', 'frankincense', 'myrrh']);
  });

  it('lets a high spear pass over men who stay on the ground, and catches one who jumps', () => {
    for (const jump of [false, true]) {
      const g = newGame();
      g.hazards = [{ id: 1, kind: 'highSpear', x: 100 }];
      if (jump) press(g);
      for (let t = 0; t < 0.8; t += STEP) step(g, STEP);
      expect(g.men.length).toBe(jump ? 2 : 3);
    }
  });

  it('clears a guard with the quickest of taps', () => {
    const g = newGame();
    g.hazards = [{ id: 1, kind: 'guard', x: 70 }];
    press(g);
    for (let t = 0; t < 1; t += STEP) {
      if (t > 0.05) release(g);
      step(g, STEP);
    }
    expect(g.men.length).toBe(3);
  });
});
