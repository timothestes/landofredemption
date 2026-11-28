// A weapon on a warrior: the script's `equip` action, and a weapon that goes
// where its warrior goes. Played on the in-memory table model, which attaches
// cards the way the game server's attach_card does.

import { describe, expect, it } from 'vitest';
import type { Lesson, LessonCard, LessonCardType } from '../../lessons/types';
import { findCard, runLesson, type RunnerOutput } from '../lessonRunner';
import { createTableModel, type TableModel } from '../tableModel';
import { playLesson } from './playLesson';

// Cards written out here, so this file does not depend on any lesson's cast.
const card = (name: string, type: LessonCardType, strength: string, toughness: string): LessonCard => ({
  key: name.toLowerCase().replace(/[^a-z]+/g, '-'),
  name,
  type,
  brigade: type === 'Hero' || type === 'GE' ? 'Gold' : 'Black',
  strength,
  toughness,
  alignment: type === 'Hero' || type === 'GE' ? 'Good' : type === 'Lost Soul' ? 'Neutral' : 'Evil',
  reference: '',
  ability: '',
  identifier: '',
  cardSet: 'Lesson',
  cardImgFile: '',
});

const SAMSON = card('Samson', 'Hero', '10', '10');
const GIDEON = card('Gideon', 'Hero', '6', '6');
const DAGGER = card('Dagger', 'GE', '2', '0');
const HONEY = card('Honey', 'GE', '2', '2');
const ARCHER = card('Archer', 'Evil Character', '3', '5');
const GIANT = card('Giant', 'Evil Character', '6', '12');
const fillers = (seat: string) => [1, 2, 3, 4, 5, 6].map((n) => card(`${seat} filler ${n}`, 'Hero', '1', '1'));

const samson = { seat: 0, name: SAMSON.name } as const;
const dagger = { seat: 0, name: DAGGER.name } as const;
const honey = { seat: 0, name: HONEY.name } as const;
const archer = { seat: 1, name: ARCHER.name } as const;
const giant = { seat: 1, name: GIANT.name } as const;
const soul = { seat: 1, name: 'Lost Soul "Widow"' } as const;

const myHand = { zone: 'hand', seat: 0 } as const;
const myTerritory = { zone: 'territory', seat: 0 } as const;
const myBattle = { zone: 'battle', seat: 0 } as const;

// Samson wins a battle with the Dagger and Honey. The Dagger is put on him
// before the battle closes, so it goes home with him and Honey is discarded.
// On his next turn he attacks again, and the Dagger goes in with him.
const armed: Lesson = {
  id: 'armed',
  learnerSeat: 0,
  firstSeat: 0,
  seats: [
    { displayName: 'You', deck: [SAMSON, DAGGER, HONEY, GIDEON, ...fillers('my')], handSize: 4 },
    {
      displayName: 'Opponent',
      deck: [card(soul.name, 'Lost Soul', '', ''), card('Lost Soul "Lost Boy"', 'Lost Soul', '', ''), ARCHER, GIANT, ...fillers('their')],
      handSize: 2,
    },
  ],
  stopped: { text: 'Stopped.', mood: 'sad' },
  steps: [
    {
      id: 'attack',
      kind: 'do',
      phase: 'battle',
      bubble: { text: 'Samson attacks.', mood: 'question' },
      allow: { moves: [{ card: samson, from: myHand, to: myBattle }] },
      expect: [{ type: 'cardInBattle', card: samson, side: 0 }],
      notThatOne: ['Samson.'],
    },
    { id: 'block', kind: 'opponent', actions: [{ type: 'block', character: archer }] },
    {
      id: 'play-weapon',
      kind: 'do',
      bubble: { text: 'Play the Dagger.', mood: 'question' },
      allow: { moves: [{ card: dagger, from: myHand, to: myBattle }] },
      expect: [{ type: 'cardInBattle', card: dagger, side: 0 }],
      notThatOne: ['The Dagger.'],
    },
    {
      id: 'play-other',
      kind: 'do',
      bubble: { text: 'Play Honey.', mood: 'question' },
      allow: { moves: [{ card: honey, from: myHand, to: myBattle }] },
      expect: [{ type: 'cardInBattle', card: honey, side: 0 }],
      notThatOne: ['Honey.'],
    },
    {
      id: 'win',
      kind: 'do',
      bubble: { text: 'Win Battle.', mood: 'question' },
      allow: { controls: ['win-battle'] },
      expect: [{ type: 'battle', state: 'awaiting-soul' }],
      notThatOne: ['Win Battle.'],
    },
    {
      id: 'keep',
      kind: 'opponent',
      abilityEffect: true,
      bubble: { text: 'Samson keeps the Dagger.', mood: 'happy' },
      actions: [{ type: 'equip', weapon: dagger, on: samson }],
    },
    {
      id: 'soul',
      kind: 'opponent',
      actions: [{ type: 'discard', card: archer }, { type: 'chooseSoul', soul }],
    },
    {
      id: 'end-turn',
      kind: 'do',
      bubble: { text: 'End Turn.', mood: 'question' },
      allow: { controls: ['end-turn'] },
      expect: [{ type: 'turn', seat: 1 }],
      notThatOne: ['End Turn.'],
    },
    {
      id: 'their-turn',
      kind: 'opponent',
      phase: 'preparation',
      actions: [{ type: 'playToTerritory', card: giant }, { type: 'endTurn' }],
    },
    {
      id: 'attack-again',
      kind: 'do',
      phase: 'battle',
      bubble: { text: 'Samson attacks again.', mood: 'question' },
      allow: { moves: [{ card: samson, from: myTerritory, to: myBattle }] },
      expect: [{ type: 'cardInBattle', card: samson, side: 0 }],
      notThatOne: ['Samson, from your territory.'],
    },
    { id: 'armed', kind: 'say', bubbles: [{ text: 'He went in with the Dagger.', mood: 'happy' }] },
    { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [], note: '' },
  ],
};

const at = (model: TableModel, ref: { seat: 0 | 1; name: string }) => findCard(model.snapshot(), ref)!;
const spot = (model: TableModel, ref: { seat: 0 | 1; name: string }) => [at(model, ref).posX, at(model, ref).posY];

class Stop extends Error {}

/** The model and the runner's answer the first time `stepId` is on. */
async function playTo(lesson: Lesson, stepId: string): Promise<{ model: TableModel; out: RunnerOutput }> {
  const model = createTableModel(lesson);
  let reached: RunnerOutput | null = null;
  await playLesson(lesson, model, {
    onOutput: (out) => {
      if (!reached && out.stepId === stepId && out.next.kind === 'wait') {
        reached = out;
        throw new Stop();
      }
    },
  }).catch((e) => {
    if (!(e instanceof Stop)) throw e;
  });
  if (!reached) throw new Error(`never reached ${stepId}`);
  return { model, out: reached };
}

describe('a weapon put on a warrior by the script', () => {
  it('goes home with him when the battle ends, and into the next battle with him, with nothing to put right', async () => {
    const model = createTableModel(armed);
    const seen = new Map<string, () => void>();
    const first = (id: string, check: () => void) => seen.set(id, check);

    first('soul', () => {
      // Attached while the battle is still open: tucked in at Samson's place.
      expect(model.snapshot().battleState).toBe('awaiting-soul');
      expect(at(model, dagger)).toMatchObject({ zone: 'battle', attachedTo: at(model, samson).id });
      expect(spot(model, dagger)).toEqual(spot(model, samson));
      expect(at(model, honey)).toMatchObject({ zone: 'battle', attachedTo: '' });
    });
    first('end-turn', () => {
      // The loose enhancement is discarded with the battle. The weapon is not.
      expect(at(model, honey).zone).toBe('discard');
      expect(at(model, samson).zone).toBe('territory');
      expect(at(model, dagger)).toMatchObject({ zone: 'territory', ownerSeat: 0, attachedTo: at(model, samson).id });
      expect(spot(model, dagger)).toEqual(spot(model, samson));
    });
    first('armed', () => {
      // One move by the learner, of Samson. The table took the weapon along.
      expect(at(model, samson).zone).toBe('battle');
      expect(at(model, dagger)).toMatchObject({ zone: 'battle', attachedTo: at(model, samson).id, originZone: 'territory' });
      expect(spot(model, dagger)).toEqual(spot(model, samson));
    });

    const { out, trace } = await playLesson(armed, model, {
      onOutput: (o) => {
        const check = o.stepId ? seen.get(o.stepId) : undefined;
        if (!check || !o.stepId) return;
        seen.delete(o.stepId);
        check();
      },
    });
    expect(out.status).toBe('complete');
    expect([...seen.keys()]).toEqual([]);
    // Neither the weapon that travelled with Samson, nor Samson landing on
    // the very spot the weapon is tucked into, was taken for a mistake.
    expect(trace.filter((t) => t.next.kind === 'repair')).toEqual([]);
    expect([...new Set(trace.map((t) => t.stepId))]).toEqual(armed.steps.map((s) => s.id));
  });

  it('keeps the "thinking" sign off: nobody decides anything', async () => {
    const model = createTableModel(armed);
    const { trace } = await playLesson(armed, model);
    const keeping = trace.filter((t) => t.stepId === 'keep');
    expect(keeping.length).toBeGreaterThan(0);
    for (const t of keeping) expect(t.thinking).toBe(false);
    expect(keeping.find((t) => t.next.kind === 'opponent')!.next).toMatchObject({
      kind: 'opponent',
      first: false,
      action: { type: 'equip', weaponId: at(model, dagger).id, warriorId: at(model, samson).id },
    });
  });

  it('is not sent again when the table already shows it (a reload)', async () => {
    const { model } = await playTo(armed, 'win');
    await model.resolveBattle();
    await model.attachCard(at(model, dagger).id, at(model, samson).id);
    // From the first step again, on the same table: every step up to here is
    // already done, and so is the attaching.
    const { out } = await playLesson(armed, model, {
      reducers: { ...model, attachCard: () => Promise.reject(new Error('sent twice')) },
    });
    expect(out.status).toBe('complete');
    expect(at(model, dagger)).toMatchObject({ zone: 'battle', attachedTo: at(model, samson).id });
  });

  it('stops the lesson when the game server refuses it', async () => {
    const model = createTableModel(armed);
    const { out } = await playLesson(armed, model, {
      reducers: { ...model, attachCard: () => Promise.reject(new Error('Host already has an accessory attached')) },
    });
    expect(out.status).toBe('stopped');
    expect(out.stepId).toBe('keep');
    expect(out.failure).toEqual({ action: 'equip', reducer: 'attachCard', message: 'Host already has an accessory attached' });
  });
});

describe('a weapon that moves without its warrior', () => {
  it('is put back, like any other card out of place', async () => {
    const { model, out } = await playTo(armed, 'attack-again');
    const home = spot(model, dagger);
    // Not a move the step allows: the weapon alone, into the battle.
    await model.moveCard(at(model, dagger).id, 'battle', '0.8', '0.05', null);
    expect(at(model, dagger)).toMatchObject({ zone: 'battle', attachedTo: '' });

    const repair = runLesson(armed, out.progress, model.snapshot());
    expect(repair.next).toEqual({
      kind: 'repair',
      silent: false,
      repairs: [{ type: 'returnCard', cardId: at(model, dagger).id, toZone: 'territory', toSeat: 0, at: { x: home[0], y: home[1] } }],
    });
    expect(repair.tutor!.text).toBe('Samson, from your territory.');
  });
});

describe('the table model\'s attach_card', () => {
  it('takes one weapon a warrior, of the same seat', async () => {
    const { model } = await playTo(armed, 'end-turn');
    const [samsonId, daggerId] = [at(model, samson).id, at(model, dagger).id];
    const gideonId = model.cards().find((c) => c.def.name === 'Gideon')!.id;
    await expect(model.attachCard(gideonId, samsonId)).rejects.toThrow('Host already has an accessory attached');
    await expect(model.attachCard(daggerId, daggerId)).rejects.toThrow('Cannot attach a card to itself');
    const theirs = model.cards().find((c) => c.ownerSeat === 1 && c.zone === 'hand')!.id;
    await expect(model.attachCard(theirs, samsonId)).rejects.toThrow('Cannot attach opponent cards');
    // Attaching the same weapon again changes nothing.
    await model.attachCard(daggerId, samsonId);
    expect(at(model, dagger)).toMatchObject({ zone: 'territory', attachedTo: samsonId });
  });

  it('lets go of a weapon whose warrior leaves play, and of a weapon that is moved by itself', async () => {
    const { model } = await playTo(armed, 'end-turn');
    await model.moveCard(at(model, samson).id, 'discard', '', '', 0);
    // Left where it lies in the territory, loose.
    expect(at(model, dagger)).toMatchObject({ zone: 'territory', attachedTo: '' });

    const again = (await playTo(armed, 'end-turn')).model;
    await again.moveCard(at(again, dagger).id, 'discard', '', '', 0);
    expect(at(again, dagger)).toMatchObject({ zone: 'discard', attachedTo: '' });
    expect(at(again, samson).zone).toBe('territory');
  });
});
