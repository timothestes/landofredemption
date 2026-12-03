import { describe, expect, it } from 'vitest';
import { LESSONS } from '../../lessons/registry';
import { protectLesson } from '../../lessons/protect/lesson';
import type { DoStep, TableCard, TableSnapshot } from '../../lessons/types';
import { EMPTY_GATE, type LessonGate, type ResolvedTarget } from '../lessonRunner';
import { hintLine, hintTargets, STUCK_HINT_MS } from '../stuckHint';
import { createTableModel } from '../tableModel';
import { playLesson } from './playLesson';

const step = (notThatOne: string[]): DoStep =>
  ({ id: 's', kind: 'do', bubble: { text: 'Go on.', mood: 'question' }, allow: {}, expect: [], notThatOne }) as DoStep;

const tableCard = (id: string, name: string, zone: string, homeSeat: 0 | 1 = 0): TableCard =>
  ({ id, name, homeSeat, ownerSeat: homeSeat, zone, zoneIndex: 0, posX: null, posY: null, note: '', originZone: '', originPosX: null, originPosY: null }) as TableCard;

const tableOf = (cards: TableCard[]): TableSnapshot => ({ cards }) as unknown as TableSnapshot;

const gateOf = (gate: Partial<LessonGate>): LessonGate => ({ ...EMPTY_GATE, ...gate });

describe('hintLine', () => {
  it('waits ten seconds', () => {
    expect(STUCK_HINT_MS).toBe(10_000);
  });

  it('drops a leading "Not quite.", "Not that." or "Not that one."', () => {
    expect(hintLine(step(['Not quite. Take Samson from your hand and put him into battle.']))).toBe(
      'Take Samson from your hand and put him into battle.',
    );
    expect(hintLine(step(['Not that. Choose Win Battle, beside the battle zone.']))).toBe('Choose Win Battle, beside the battle zone.');
    expect(hintLine(step(['Not that one. Choose Win Battle, next to the battle zone.']))).toBe(
      'Choose Win Battle, next to the battle zone.',
    );
  });

  it('leaves a plain instruction as it is', () => {
    expect(hintLine(step(['Put one of your Heroes into battle to attack.', 'Something else.']))).toBe(
      'Put one of your Heroes into battle to attack.',
    );
  });

  it('has nothing to say for a step with no lines', () => {
    expect(hintLine(step([]))).toBeNull();
  });

  it('has a hint for every action step in the course', () => {
    for (const { lesson } of LESSONS) {
      for (const s of lesson.steps) {
        if (s.kind !== 'do') continue;
        const line = hintLine(s);
        expect(line, `${lesson.id}/${s.id}`).toBeTruthy();
        expect(line, `${lesson.id}/${s.id}`).not.toMatch(/^Not\b/);
      }
    }
  });
});

describe('hintTargets', () => {
  const joab = tableCard('1', 'Joab', 'hand');
  const sibbechai = tableCard('2', 'Sibbechai', 'hand');
  const soul = tableCard('3', 'Lost Boy', 'land-of-bondage', 1);
  const inDeck = tableCard('4', 'Lost Girl', 'deck', 1);
  const table = tableOf([joab, sibbechai, soul, inDeck]);
  const to = [{ zone: 'battle' as const, seat: 0 as const }];

  it('rings only the phase bar on a step that waits for a phase', () => {
    const gate = gateOf({ phases: ['battle'], moves: [{ cardId: '1', cardName: 'Joab', to }, { cardId: '2', cardName: 'Sibbechai', to }] });
    expect(hintTargets(gate, table)).toEqual([{ kind: 'control', control: 'phase-bar' }]);
  });

  it('rings every card it lets move, then every menu card, then every live control', () => {
    const gate = gateOf({
      moves: [{ cardId: '1', cardName: 'Joab', to }, { cardId: '2', cardName: 'Sibbechai', to }],
      menus: [{ cardId: '3', items: ['rescue'] }],
      controls: ['battle-lost'],
    });
    const expected: ResolvedTarget[] = [
      { kind: 'card', cardId: '1', card: { seat: 0, name: 'Joab' } },
      { kind: 'card', cardId: '2', card: { seat: 0, name: 'Sibbechai' } },
      { kind: 'card', cardId: '3', card: { seat: 1, name: 'Lost Boy' } },
      { kind: 'control', control: 'battle-lost' },
    ];
    expect(hintTargets(gate, table)).toEqual(expected);
  });

  it('rings a card once when it can be moved and has a menu', () => {
    const gate = gateOf({ moves: [{ cardId: '3', cardName: 'Lost Boy', to }], menus: [{ cardId: '3', items: ['rescue'] }] });
    expect(hintTargets(gate, table)).toEqual([{ kind: 'card', cardId: '3', card: { seat: 1, name: 'Lost Boy' } }]);
  });

  it('leaves out a card still in a deck, unless a search window shows it', () => {
    const moves = [{ cardId: '4', cardName: 'Lost Girl', to }];
    expect(hintTargets(gateOf({ moves }), table)).toEqual([]);
    expect(hintTargets(gateOf({ moves, search: '4' }), table)).toEqual([
      { kind: 'windowCard', cardId: '4', card: { seat: 1, name: 'Lost Girl' } },
    ]);
  });

  it('rings a menu card in a deck where its window shows it', () => {
    expect(hintTargets(gateOf({ menus: [{ cardId: '4', items: ['ability'] }] }), table)).toEqual([
      { kind: 'windowCard', cardId: '4', card: { seat: 1, name: 'Lost Girl' } },
    ]);
  });

  it('rings the souls the chooser may give up, not the chooser, when the step names them', () => {
    expect(hintTargets(gateOf({ controls: ['soul-chooser'], souls: ['3'] }), table)).toEqual([
      { kind: 'windowCard', cardId: '3', card: { seat: 1, name: 'Lost Boy' } },
    ]);
    expect(hintTargets(gateOf({ controls: ['soul-chooser'] }), table)).toEqual([{ kind: 'control', control: 'soul-chooser' }]);
  });

  it('rings only what a window shows while it is open over the table', () => {
    const gate = gateOf({ moves: [{ cardId: '4', cardName: 'Lost Girl', to }], search: '4', menus: [{ cardId: '1', items: ['ability'] }] });
    const lostGirl: ResolvedTarget = { kind: 'windowCard', cardId: '4', card: { seat: 1, name: 'Lost Girl' } };
    expect(hintTargets(gate, table, true)).toEqual([lostGirl]);
    expect(hintTargets(gate, table, false)).toEqual([lostGirl, { kind: 'card', cardId: '1', card: { seat: 0, name: 'Joab' } }]);
  });

  it('rings both Heroes at "Pick a Hero", and the phase bar on the way to Battle', async () => {
    const model = createTableModel(protectLesson);
    const seen: Record<string, ResolvedTarget[]> = {};
    await playLesson(protectLesson, model, {
      onOutput: (out) => {
        if (!out.stepId || out.status !== 'do' || seen[out.stepId]) return;
        if (out.gate.moves.length === 0 && !out.gate.phases) return;
        seen[out.stepId] = hintTargets(out.gate, model.snapshot());
      },
    });
    const names = (targets: ResolvedTarget[]) => targets.map((t) => (t.kind === 'card' ? t.card.name : t.kind));
    expect(names(seen['t1-attack'])).toEqual(['Joab', 'Sibbechai']);
    expect(seen['t1-to-battle']).toEqual([{ kind: 'control', control: 'phase-bar' }]);
  });
});
