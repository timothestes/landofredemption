import { describe, expect, it, vi } from 'vitest';
import type { TerritoryLayout } from '@/app/play/lesson/lessonCanvasHandle';
import { LESSONS } from '../../lessons/registry';
import type { Lesson, LessonCard, Seat, TableSnapshot } from '../../lessons/types';
import { createTableModel, type TableModel } from '../tableModel';
import { makeTidier, territoriesToTidy, type DueLayout } from '../territoryTidy';
import { playLesson } from './playLesson';
import { layoutOn, showing, tidierOn, type Screen } from './tidyTable';

const card = (name: string, type: LessonCard['type']): LessonCard => ({
  key: name, name, type, brigade: type === 'Hero' ? 'Gold' : 'Brown', strength: '5', toughness: '5', alignment: 'Neutral',
  reference: '', ability: '', identifier: '', cardSet: '', cardImgFile: '',
});

/** A table with these cards in each hand, and nothing else. */
function tableOf(mine: LessonCard[], theirs: LessonCard[] = []): TableModel {
  return createTableModel({
    learnerSeat: 0,
    firstSeat: 0,
    seats: [{ deck: mine, handSize: mine.length }, { deck: theirs, handSize: theirs.length }],
    steps: [],
  } as unknown as Lesson);
}

const HERO = card('Samson', 'Hero');
const SECOND = card('Gideon', 'Hero');
const EVIL = card('Pharaoh', 'Evil Character');
const DOMINANT = card('Son of God', 'Dominant');
const WEAPON = card("Ehud's Dagger", 'GE');

const find = (model: TableModel, name: string) => model.cards().find((c) => c.def.name === name)!;
const putDown = (model: TableModel, name: string, seat: Seat = 0, x = '0.3', y = '0.4') =>
  model.moveCard(find(model, name).id, 'territory', x, y, seat);
const due = (model: TableModel) => territoriesToTidy(model.snapshot(), layoutOn(model));
const seatsDue = (model: TableModel) => due(model).map((d) => d.seat);
const tidyNow = async (model: TableModel) => { await tidierOn(model)(model.snapshot()); };

describe('when a Territory is due a tidy', () => {
  it('is once a card has landed in it, whichever seat put it there', async () => {
    const model = tableOf([HERO], [SECOND]);
    expect(due(model)).toEqual([]);
    await putDown(model, 'Samson');
    expect(seatsDue(model)).toEqual([0]);
    await putDown(model, 'Gideon', 1);
    expect(seatsDue(model)).toEqual([0, 1]);
  });

  it('is not once it has been laid out, until another card lands', async () => {
    const model = tableOf([HERO, EVIL]);
    await putDown(model, 'Samson');
    await tidyNow(model);
    expect(due(model)).toEqual([]);
    await putDown(model, 'Pharaoh');
    expect(seatsDue(model)).toEqual([0]);
    await tidyNow(model);
    expect(due(model)).toEqual([]);
  });

  it('is not while a battle is open, and is once its cards are home', async () => {
    const model = tableOf([HERO, EVIL]);
    await model.setPhase('battle');
    await model.enterBattle(find(model, 'Samson').id, '0.6', '0.2');
    // A card that lands beside the fight waits with the rest.
    await putDown(model, 'Pharaoh');
    expect(due(model)).toEqual([]);
    await model.endBattle();
    expect(find(model, 'Samson').zone).toBe('territory');
    expect(seatsDue(model)).toEqual([0]);
  });

  it('is not in the Battle Phase before anyone has attacked', async () => {
    const model = tableOf([HERO]);
    await putDown(model, 'Samson');
    expect(territoriesToTidy({ ...model.snapshot(), phase: 'battle' }, layoutOn(model))).toEqual([]);
  });

  it('is not when the card put there is a Dominant, which stays where it was put', async () => {
    const model = tableOf([HERO, DOMINANT]);
    await putDown(model, 'Son of God');
    expect(due(model)).toEqual([]);
    await putDown(model, 'Samson');
    await tidyNow(model);
    expect(find(model, 'Son of God')).toMatchObject({ posX: '0.3', posY: '0.4' });
    expect(due(model)).toEqual([]);
  });

  it('is when only the order the cards are painted in is wrong', async () => {
    // On a phone they overlap, so a card over the wrong neighbour hides it.
    const model = tableOf([HERO, SECOND]);
    await putDown(model, 'Samson');
    await putDown(model, 'Gideon');
    await tidyNow(model);
    const [first, second] = [...model.cards()].sort((a, b) => a.zoneIndex - b.zoneIndex);
    [first.zoneIndex, second.zoneIndex] = [second.zoneIndex, first.zoneIndex];
    expect(seatsDue(model)).toEqual([0]);
  });

  it('leaves a weapon on its warrior, and never counts it as out of place', async () => {
    const model = tableOf([SECOND, HERO, WEAPON]);
    await putDown(model, 'Samson');
    await putDown(model, 'Gideon');
    await model.attachCard(find(model, "Ehud's Dagger").id, find(model, 'Samson').id);
    const [{ layout }] = due(model);
    expect(layout.orderedIds).not.toContain(find(model, "Ehud's Dagger").id);
    await tidyNow(model);
    expect(find(model, "Ehud's Dagger")).toMatchObject({ zone: 'territory', attachedTo: find(model, 'Samson').id });
    expect(due(model)).toEqual([]);
  });

  it('is not while the canvas has no layout, or still draws a card that has left', async () => {
    const model = tableOf([HERO, SECOND]);
    await putDown(model, 'Samson');
    await putDown(model, 'Gideon');
    expect(territoriesToTidy(model.snapshot(), () => null)).toEqual([]);
    const behind = layoutOn(model)(0);
    await model.moveCard(find(model, 'Gideon').id, 'discard', '', '', 0);
    expect(territoriesToTidy(model.snapshot(), (seat) => (seat === 0 ? behind : null))).toEqual([]);
  });
});

describe('the tidier', () => {
  const layout = (id: string, x = '0.1'): TerritoryLayout => ({ orderedIds: [id], positions: { [id]: { posX: x, posY: '0.1' } } });
  const table = (cards: Array<{ id: string; seat: Seat }>, over: Partial<TableSnapshot> = {}): TableSnapshot => ({
    cards: cards.map((c) => ({ id: c.id, zone: 'territory', ownerSeat: c.seat, zoneIndex: 0, posX: 0.5, posY: 0.5 })),
    battleState: '', phase: 'preparation', ...over,
  } as unknown as TableSnapshot);
  const layoutOf = (seat: Seat) => layout(seat === 0 ? 'mine' : 'theirs');
  const both = table([{ id: 'mine', seat: 0 }, { id: 'theirs', seat: 1 }]);
  const sender = () => vi.fn((_due: DueLayout) => Promise.resolve());

  it('sends both Territories, and settles when both are done', async () => {
    let finish = () => {};
    const send = vi.fn(({ seat }: DueLayout) => (seat === 0 ? Promise.resolve() : new Promise<void>((r) => { finish = r; })));
    const done = vi.fn();
    const tidying = makeTidier({ layoutOf, send, held: () => false })(both);
    void tidying!.then(done);
    expect(send.mock.calls.map(([d]) => d.seat)).toEqual([0, 1]);
    await Promise.resolve();
    expect(done).not.toHaveBeenCalled();
    finish();
    await tidying;
    expect(done).toHaveBeenCalled();
  });

  it('answers null, so the lesson goes straight on, with nothing to do', () => {
    const send = sender();
    const tidy = makeTidier({ layoutOf, send, held: () => false });
    expect(tidy({ ...both, battleState: 'active' })).toBeNull();
    expect(tidy(table([]))).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it('moves nothing under a card the learner is holding: it waits, and sends once it is let go', async () => {
    const send = sender();
    let holding = true;
    const tidy = makeTidier({ layoutOf, send, held: () => holding });
    await tidy(both);
    expect(send).not.toHaveBeenCalled();
    holding = false;
    await tidy(both);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('does not ask again for a layout the server did not carry out, and the lesson goes on', async () => {
    const send = sender();
    const tidy = makeTidier({ layoutOf, send, held: () => false });
    await tidy(both);
    expect(tidy(both)).toBeNull();
    expect(send).toHaveBeenCalledTimes(2);
    // Once nothing is due, the same layout may be asked for another time (a rewind puts the cards back).
    expect(tidy({ ...both, battleState: 'active' })).toBeNull();
    await tidy(both);
    expect(send).toHaveBeenCalledTimes(4);
  });
});

// Every written lesson, played through by a learner who does as Tim asks.
describe.each(LESSONS.map((entry) => [entry.lesson.id, entry.lesson] as const))('the %s lesson', (_id, lesson) => {
  it('gives a spot only to a Dominant: the table finds every other card\'s', () => {
    const typeOf = (ref: { seat: Seat; name: string }) =>
      [...lesson.seats[ref.seat].deck, ...(lesson.seats[ref.seat].reserve ?? [])].find((c) => c.name === ref.name)?.type;
    for (const step of lesson.steps) {
      if (step.kind !== 'opponent') continue;
      for (const a of step.actions) {
        if (a.type === 'playToTerritory') expect(a.at !== undefined, `${step.id}: ${a.card.name}`).toBe(typeOf(a.card) === 'Dominant');
      }
    }
  });

  it.each<Screen>(['desktop', 'phone'])('keeps both Territories in order outside a battle, with nothing it asks for out of reach (%s)', async (screen) => {
    const model = createTableModel(lesson);
    const layoutOf = layoutOn(model, screen);
    const wrong = new Set<string>();
    let looks = 0;
    const { out } = await playLesson(lesson, model, {
      screen,
      byHand: true,
      onOutput: (o) => {
        if (o.next.kind !== 'wait' && o.next.kind !== 'linger') return;
        for (const { seat } of territoriesToTidy(model.snapshot(), layoutOf)) wrong.add(`${o.stepId}: seat ${seat} is not in order`);
        if (model.snapshot().battleState === '') looks += layoutOf(0) || layoutOf(1) ? 1 : 0;
        // The cards asked for are drawn over the rest. A quarter of a phone's card is a strip 15 px wide.
        const asked = new Set([...o.gate.moves, ...o.gate.menus].map((m) => m.cardId));
        for (const [c, share] of showing(model, lesson.learnerSeat, screen, asked)) {
          if (asked.has(c.id) && share < 0.25) wrong.add(`${o.stepId}: ${c.def.name} is asked for and shows ${Math.round(share * 100)}%`);
        }
      },
    });
    expect(out.status).toBe('complete');
    expect([...wrong]).toEqual([]);
    expect(looks).toBeGreaterThan(3);
  });
});
