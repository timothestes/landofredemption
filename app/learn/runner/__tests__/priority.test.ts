// Action Priority in a lesson (lesson 4): the learner asks with the toolbar's
// Priority button and the scripted opponent grants it; the opponent asks and
// the learner grants it on the centre prompt. Played on the in-memory table
// model, like the runner's other tests.

import { describe, expect, it } from 'vitest';
import type { Lesson, LessonCard, LessonCardType } from '../../lessons/types';
import { runLesson, startProgress, type LessonProgress, type RunnerOutput } from '../lessonRunner';
import { createTableModel } from '../tableModel';
import { playLesson } from './playLesson';

const card = (name: string, type: LessonCardType, strength = '', toughness = ''): LessonCard => ({
  key: name.toLowerCase().replace(/[^a-z]+/g, '-'),
  name,
  type,
  brigade: type === 'Hero' ? 'Gold' : 'Black',
  strength,
  toughness,
  alignment: type === 'Hero' ? 'Good' : 'Evil',
  reference: '',
  ability: '',
  identifier: '',
  cardSet: 'Lesson',
  cardImgFile: '',
});

const FILLER = card('Filler', 'Hero', '1', '1');
const deck = (n: number) => Array.from({ length: n }, (_, i) => card(`Filler ${i}`, 'Hero', '1', '1'));

const priority: Lesson = {
  id: 'priority',
  learnerSeat: 0,
  firstSeat: 1,
  seats: [
    { displayName: 'You', deck: deck(4), handSize: 2 },
    { displayName: 'Opponent', deck: [FILLER, ...deck(3)], handSize: 2 },
  ],
  stopped: { text: 'Stopped.', mood: 'sad' },
  steps: [
    {
      id: 'ask',
      kind: 'do',
      bubble: { text: 'To play a Dominant on their turn, ask for priority first. Choose Priority.', mood: 'question' },
      allow: { controls: ['priority'] },
      expect: [{ type: 'request', zone: 'action-priority', from: 0, state: 'pending' }],
      notThatOne: ['Not quite. Choose Priority.'],
    },
    {
      id: 'grant',
      kind: 'opponent',
      bubble: { text: 'They pass, and grant you priority.', mood: 'happy' },
      actions: [{ type: 'grantPriority' }],
    },
    {
      id: 'their-ask',
      kind: 'opponent',
      bubble: { text: 'Now they ask you for priority.', mood: 'happy' },
      actions: [{ type: 'requestPriority' }],
    },
    {
      id: 'grant-theirs',
      kind: 'do',
      bubble: { text: 'Choose Grant.', mood: 'question' },
      allow: { controls: ['grant-priority'] },
      expect: [{ type: 'request', zone: 'action-priority', from: 1, state: 'approved' }],
      notThatOne: ['Not quite. Choose Grant.'],
    },
    {
      id: 'close',
      kind: 'opponent',
      bubble: { text: 'They play their Dominant.', mood: 'happy' },
      actions: [{ type: 'closePriority' }],
    },
    { id: 'done', kind: 'complete', bubble: { text: 'Done.', mood: 'happy' }, learned: [] },
  ],
};

const stepIndex = (id: string) => priority.steps.findIndex((s) => s.id === id);
const at = (id: string): LessonProgress => ({ ...startProgress(), stepIndex: stepIndex(id) });

describe('priority in a lesson', () => {
  it('plays through: the learner asks and is granted, then grants their ask', async () => {
    const model = createTableModel(priority);
    const seen: string[] = [];
    const { out } = await playLesson(priority, model, {
      onOutput: (o: RunnerOutput) => {
        if (seen.at(-1) !== o.stepId) seen.push(o.stepId);
      },
    });
    expect(out.status).toBe('complete');
    expect(seen).toEqual(['ask', 'grant', 'their-ask', 'grant-theirs', 'close', 'done']);
    // Every request was closed inside its own steps.
    expect(model.snapshot().requests).toEqual([]);
  });

  it('opens the Priority control on the ask step, and Grant on the grant step', async () => {
    const model = createTableModel(priority);
    expect(runLesson(priority, startProgress(), model.snapshot()).gate.controls).toEqual(['priority']);
    await model.requestPriority(1);
    expect(runLesson(priority, at('grant-theirs'), model.snapshot()).gate.controls).toEqual(['grant-priority']);
  });

  it("waits on the ask step until the learner's request is pending", async () => {
    const model = createTableModel(priority);
    expect(runLesson(priority, startProgress(), model.snapshot()).stepId).toBe('ask');
    await model.requestPriority(0);
    expect(runLesson(priority, startProgress(), model.snapshot()).stepId).toBe('grant');
  });

  it('grants the pending request of the learner, by its id', async () => {
    const model = createTableModel(priority);
    await model.requestPriority(0);
    const out = runLesson(priority, at('grant'), model.snapshot());
    const id = model.snapshot().requests?.[0].id;
    expect(out.next).toMatchObject({ kind: 'opponent', action: { type: 'grantPriority', requestId: id } });
  });

  it('after a reload, skips a grant already made and an ask already made', async () => {
    const model = createTableModel(priority);
    await model.requestPriority(0);
    await model.approveRequest(model.snapshot().requests![0].id);
    // Granted, then completed by the learner's client.
    await model.completeRequest(model.snapshot().requests![0].id, false);
    expect(runLesson(priority, at('grant'), model.snapshot()).next.kind).not.toBe('opponent');
    await model.requestPriority(1);
    expect(runLesson(priority, at('their-ask'), model.snapshot()).next.kind).not.toBe('opponent');
  });

  it('closes their granted request before they play, and only theirs', async () => {
    const model = createTableModel(priority);
    await model.requestPriority(1);
    const theirs = model.snapshot().requests![0].id;
    await model.approveRequest(theirs);
    const out = runLesson(priority, at('close'), model.snapshot());
    expect(out.next).toMatchObject({ kind: 'opponent', action: { type: 'closePriority', requestId: theirs } });
  });
});

describe('the table model: priority requests, as the server keeps them', () => {
  it('refuses a second pending request from the same seat', async () => {
    const model = createTableModel(priority);
    await model.requestPriority(0);
    await expect(model.requestPriority(0)).rejects.toThrow('You already have a pending search request');
  });

  it('approves only a pending request, and completes only an approved one', async () => {
    const model = createTableModel(priority);
    await model.requestPriority(1);
    const id = model.snapshot().requests![0].id;
    await expect(model.completeRequest(id, false)).rejects.toThrow();
    await model.approveRequest(id);
    await expect(model.approveRequest(id)).rejects.toThrow('Request is not pending');
    await model.completeRequest(id, false);
    expect(model.snapshot().requests).toEqual([]);
  });

  it('deletes a denied request', async () => {
    const model = createTableModel(priority);
    await model.requestPriority(1);
    await model.denyRequest(model.snapshot().requests![0].id);
    expect(model.snapshot().requests).toEqual([]);
  });
});
