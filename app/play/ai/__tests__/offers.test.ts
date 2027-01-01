import { describe, expect, it } from 'vitest';
import { quickMove } from '@/lib/battleRules/ai';
import { charactersOf, defOf } from '@/lib/battleRules/engine';
import { createGame, type GameState } from '@/lib/battleRules/game';
import { questionFor } from '../choices';
import { advanceTable, isLosing, needsTime, settle, type Table } from '../offers';

/** A game where the person holds a Dominant, on their own turn, with something to rescue. */
function withDominant(): Table {
  for (let seed = 1; ; seed++) {
    const table = settle(createGame({ seed, first: 0 }), 0);
    if (table.held) return table;
  }
}

/** Plays whole games and collects the times the person is asked outright about a Dominant. */
function askedOver(seeds: number, autoPass?: boolean, decks?: ['K' | 'L', 'K' | 'L']) {
  const asked: GameState[] = [];
  for (let seed = 1; seed <= seeds; seed++) {
    let a = seed;
    const random = () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296);
    let table = settle(createGame({ seed, decks }), 0, { autoPass });
    for (let s = table.state; s.decision; s = table.state) {
      if (s.decision.player === 0 && s.decision.kind === 'dominant') asked.push(s);
      table = advanceTable(table, quickMove(s, random, 0.3), 0);
    }
  }
  return asked;
}

describe('Dominant offers', () => {
  it('ask only when an attack is getting through an empty side and a Dominant can add an Evil Character', () => {
    for (const decks of [['K', 'L'], ['L', 'K']] as const) {
      const asked = askedOver(20, false, [...decks]);
      expect(asked.length).toBeGreaterThan(0);
      for (const s of asked) {
        expect(s.active).toBe(1);
        expect(charactersOf(s, 0)).toEqual([]);
        const saves = decks[0] === 'K' ? 'Murderous Command' : 'Warrior Overtaken';
        expect(s.decision!.options.map((o) => o.label)).toContain(`Play ${saves}`);
        expect(questionFor({ state: s }, 0)!.ask).toMatch(new RegExp(`^Play ${saves} now, or (lose a Lost Soul|let the battle end)\\?$`));
      }
    }
  }, 30000);

  it('never ask with auto-pass on', () => {
    expect(askedOver(20, true)).toEqual([]);
  }, 30000);

  it('ask before a battle is lost to an empty side, however many Lost Souls there are to give up', () => {
    let asked = 0;
    for (let seed = 1; seed <= 40; seed++) {
      let a = seed;
      const random = () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296);
      let table = settle(createGame({ seed }), 0);
      while (table.state.decision) {
        const was = table.state;
        table = advanceTable(table, quickMove(was, random, 0.3), 0);
        const s = table.state;
        const ending = table.steps?.find((step) => step.ending)?.state;
        // The Lost Soul is only given up once a Dominant that adds an Evil Character has been turned down.
        if (s.decision?.kind === 'surrender' && s.decision.player === 0 && s.cards.some((c) => c.owner === 0 && c.zone === 'hand' && c.name === 'Murderous Command') && ending && charactersOf(ending, 0).length === 0) {
          expect(was.decision).toMatchObject({ player: 0, kind: 'dominant' });
          expect(questionFor({ state: was }, 0)!.ask).toBe('Play Murderous Command now, or lose a Lost Soul?');
          asked++;
        }
      }
    }
    expect(asked).toBeGreaterThan(0);
  }, 30000);

  it('are folded into a choice the person has anyway', () => {
    const { state, held } = withDominant();
    expect(state.decision).toMatchObject({ player: 0, kind: 'turn' });
    expect(held!.decision).toMatchObject({ player: 0, kind: 'dominant' });
  });

  it('can still be taken from there', () => {
    const { held } = withDominant();
    const { state } = advanceTable({ state: held! }, 0, 0);
    const played = held!.decision!.options[0].cards[0];
    expect(['played', 'discard']).toContain(state.cards[played].zone);
  });

  it('never ask outright outside a battle, and the game always reaches an end', () => {
    for (let seed = 1; seed <= 20; seed++) {
      let a = seed;
      const random = () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296);
      let table = settle(createGame({ seed }), 0);
      let asked = 0;
      for (let s: GameState = table.state; s.decision; s = table.state) {
        if (s.decision.player === 0 && s.decision.kind === 'dominant') {
          asked++;
          expect(s.game.stage).toBe('battle');
        }
        table = advanceTable(table, quickMove(s, random, 0.3), 0);
        // A battle seen to end is not taken back.
        if (table.held?.game.stage === 'battle') expect(table.state.game.stage).toBe('battle');
      }
      expect(table.state.game.winner).toBeDefined();
      expect(asked).toBeLessThan(10);
    }
  }, 30000);
});

describe('Time to reach for a Dominant', () => {
  it('is given in a battle while the computer is to move, for any Dominant but Son of God', () => {
    let given = 0;
    for (let seed = 1; seed <= 20; seed++) {
      let a = seed;
      const random = () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296);
      let table = settle(createGame({ seed }), 0);
      while (table.state.decision) {
        if (table.state.decision.player === 1) {
          const playable = questionFor(table, 0)?.choices.map((c) => c.label) ?? [];
          const timely = table.held?.game.stage === 'battle' && playable.some((l) => l !== 'Play Son of God');
          expect(needsTime(table)).toBe(timely);
          expect(needsTime({ ...table, autoPass: true })).toBe(false);
          if (timely) given++;
        }
        table = advanceTable(table, quickMove(table.state, random, 0.3), 0);
      }
    }
    expect(given).toBeGreaterThan(0);
  }, 30000);
});

describe('The end of a battle', () => {
  it('is shown first as it was decided, with the last card played still there', () => {
    let shown = 0;
    for (let seed = 1; seed <= 10; seed++) {
      let table = settle(createGame({ seed }), 0);
      while (table.state.decision) {
        const was = table.state;
        table = advanceTable(table, quickMove(was, () => 0.5, 0), 0);
        const ending = table.steps?.find((step) => step.ending)?.state;
        if (!ending) continue;
        shown++;
        expect(was.game.stage).toBe('battle');
        expect(ending.game.stage).toBe('battle');
        // The rest of the log follows on from it, and tells how the battle ended.
        const { log } = ending;
        expect(table.state.log.slice(0, log.length)).toEqual(log);
        expect(table.state.log.slice(log.length).join()).toMatch(/battle|attack|Both sides|Stalemate|protected/);
      }
    }
    expect(shown).toBeGreaterThan(10);
  }, 30000);

  it('does not wait for a pass when the computer has passed and nothing can be played', () => {
    for (let seed = 1; seed <= 20; seed++) {
      let table = settle(createGame({ seed }), 0);
      while (table.state.decision) {
        const { state: s } = table;
        const holdsDominant = s.cards.some((c) => c.owner === 0 && c.zone === 'hand' && defOf(c).kind === 'dominant');
        if (s.decision!.player === 0 && s.decision!.kind === 'initiative' && s.passes > 0 && !holdsDominant) expect(s.decision!.options.length).toBeGreaterThan(1);
        table = advanceTable(table, quickMove(s, () => 0.5, 0), 0);
      }
    }
  }, 30000);
});

describe('Letting a lost battle end', () => {
  it('is the last the person is asked about it while they are losing, whatever the computer adds', () => {
    let addedTo = 0;
    for (let seed = 1; seed <= 40; seed++) {
      let a = seed;
      const random = () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296);
      let table = settle(createGame({ seed }), 0);
      let gone: GameState | undefined;
      while (table.state.decision) {
        const was = table.state;
        const mine = was.decision!.player === 0;
        if (was.game.stage !== 'battle') gone = undefined;
        if (mine && isLosing(was)) expect(gone).toBeUndefined();
        const index = mine && isLosing(was) ? was.decision!.options.length - 1 : quickMove(was, random, 0.3);
        table = advanceTable(table, index, 0);
        if (mine && isLosing(was)) gone = was;
        else if (gone && !mine && was.decision!.options[index].cards.length > 0 && was.decision!.kind === 'dominant') addedTo++;
      }
    }
    // The computer did play on in some of them.
    expect(addedTo).toBeGreaterThan(0);
  }, 60000);
});

describe('Stops', () => {
  const GATES = ['upkeep', 'preparation', 'battle', 'discard', 'end'];
  const PHASE = { draw: 0, preparation: 2, attack: 3, battle: 3, discard: 4, over: 5 };

  it.each(GATES)('pause the computer once before %s, and the game goes on from there', (gate) => {
    for (let seed = 1; seed <= 8; seed++) {
      let a = seed;
      const random = () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296);
      let table = settle(createGame({ seed, first: 0 }), 0, { stops: [gate], autoPass: true });
      let paused = 0;
      let turn = 0;
      while (table.state.decision) {
        const s = table.state;
        if (table.stopped) {
          paused++;
          turn = s.game.turn;
          expect(table.stopped).toBe(gate);
          expect(table.stops).toEqual([]);
          // Never late by more than the phase the stop is for.
          if (s.active === 1) expect(PHASE[s.game.stage]).toBeLessThanOrEqual(GATES.indexOf(gate) + 2);
          const question = questionFor(table, 0)!;
          expect(question.waiting).toBeUndefined();
          expect(question.choices.at(-1)!.label).toBe('Go on');
          table = question.choices.at(-1)!.play();
          expect(table.stopped).toBeUndefined();
          continue;
        }
        table = advanceTable(table, quickMove(s, random, 0.3), 0);
      }
      expect(paused).toBe(1);
      expect(turn).toBe(2);
    }
  }, 30000);

  it('let a Dominant be played before the computer goes on', () => {
    for (let seed = 1; ; seed++) {
      let a = seed;
      const random = () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296);
      let table = settle(createGame({ seed, first: 0 }), 0, { stops: ['battle'], autoPass: true });
      while (table.state.decision && !table.stopped) table = advanceTable(table, quickMove(table.state, random, 0.3), 0);
      const dominant = questionFor(table, 0)?.choices.find((c) => c.cards.length > 0);
      if (!dominant) continue;
      const after = dominant.play();
      expect(['played', 'discard']).toContain(after.state.cards[dominant.cards[0]].zone);
      expect(after.state.game.stage).toBe('preparation');
      return;
    }
  }, 30000);
});
