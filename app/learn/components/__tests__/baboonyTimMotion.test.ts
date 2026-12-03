import { describe, expect, it } from 'vitest';
import { firstBattleLesson } from '../../lessons/firstBattle/lesson';
import { readingTimeMs } from '../../runner/useLessonRunner';
import {
  BREATH,
  CHAR_MS,
  GESTURES,
  charsShownAt,
  leanMotion,
  mouthTimes,
  planSpeech,
  talkMotion,
  type TimMotion,
} from '../baboonyTimMotion';

const HELLO = "Hi, I'm BaboonyTim! Let's play your first game of Redemption.";
const REST = 'translate(0%, 0%) rotate(0deg) scale(1, 1)';

/** Every line Tim can say in the lesson. */
const LINES: string[] = [
  firstBattleLesson.stopped.text,
  ...firstBattleLesson.steps.flatMap((step) => {
    if (step.kind === 'say') return step.bubbles.map((b) => b.text);
    if (step.kind === 'do') return [step.bubble.text, ...step.notThatOne];
    if (step.kind === 'branch' || step.kind === 'rewind') return [];
    return [step.bubble.text];
  }),
];

/** The numbers in a keyframe's transform: shift %, lift % (up is negative), tilt, scale x, scale y. */
const numbers = (transform: string) => (transform.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

function expectPlayable(move: TimMotion) {
  const offsets = move.keyframes.map((k) => k.offset);
  expect(offsets[0]).toBe(0);
  expect(offsets[offsets.length - 1]).toBe(1);
  expect([...offsets].sort((a, b) => a - b)).toEqual(offsets);
}

describe('the rhythm of a line', () => {
  it('shows nothing at the start and the whole line at the end, never going back', () => {
    const plan = planSpeech(HELLO);
    expect(charsShownAt(plan, 0)).toBe(0);
    expect(charsShownAt(plan, plan.durationMs)).toBe(HELLO.length);
    let last = 0;
    for (let ms = 0; ms <= plan.durationMs; ms += 10) {
      const shown = charsShownAt(plan, ms);
      expect(shown).toBeGreaterThanOrEqual(last);
      last = shown;
    }
  });

  it('types at the old steady rate, plus a pause at each comma and full stop inside the line', () => {
    expect(planSpeech('one two three').durationMs).toBe(13 * CHAR_MS);
    const comma = planSpeech('one, two').durationMs - 8 * CHAR_MS;
    const stop = planSpeech('one. two').durationMs - 8 * CHAR_MS;
    expect(comma).toBeGreaterThan(0);
    expect(stop).toBeGreaterThan(comma);
    // Nothing to wait for after the last word.
    expect(planSpeech('one two.').durationMs).toBe(8 * CHAR_MS);
  });

  it('holds the text still through a pause', () => {
    const plan = planSpeech('Not that one. Pick up Samson.');
    const stop = plan.beats.find((b) => b.end === '.')!;
    const pauseStart = stop.atMs + stop.ms;
    expect(charsShownAt(plan, pauseStart)).toBe('Not that one. '.length);
    expect(charsShownAt(plan, pauseStart + 200)).toBe('Not that one. '.length);
  });

  it('breaks a line into beats at its marks, and runs short words together', () => {
    const plan = planSpeech(HELLO);
    expect(plan.beats.map((b) => b.end)).toEqual([',', '!', '', '', '', '.']);
    // The beats are not all one length: he does not talk like a metronome.
    expect(new Set(plan.beats.map((b) => b.ms)).size).toBeGreaterThan(2);
  });

  it('opens the mouth once a beat and shuts it before the next, and through every pause', () => {
    for (const line of LINES) {
      const plan = planSpeech(line);
      const times = mouthTimes(plan);
      expect(times.map((t) => t.open)).toEqual(plan.beats.flatMap(() => [true, false]));
      const at = times.map((t) => t.atMs);
      expect([...at].sort((a, b) => a - b), line).toEqual(at);
      plan.beats.forEach((beat, i) => {
        const shut = times[i * 2 + 1].atMs;
        expect(shut - beat.atMs, line).toBeGreaterThanOrEqual(80);
        // An open mouth never runs more than a moment into the silence after a short word.
        expect(shut, line).toBeLessThanOrEqual(beat.atMs + Math.max(beat.ms, 80));
      });
    }
  });

  it('every line of the lesson is typed out well before the opponent acts on it', () => {
    for (const line of LINES) {
      expect(planSpeech(line).durationMs, line).toBeLessThanOrEqual(readingTimeMs(line) - 500);
    }
  });
});

describe('his moves', () => {
  it('the bob of a line starts and ends at rest, and is at rest through each pause', () => {
    const plan = planSpeech(HELLO);
    const move = talkMotion(plan, 'body');
    expectPlayable(move);
    expect(move.durationMs).toBe(plan.durationMs);
    expect(move.keyframes[0].transform).toBe(REST);
    expect(move.keyframes[move.keyframes.length - 1].transform).toBe(REST);
    for (const beat of plan.beats) {
      const start = move.keyframes.find((k) => Math.abs(k.offset * plan.durationMs - beat.atMs) < 1);
      expect(start?.transform).toBe(REST);
    }
  });

  it('hops on "!" and only tilts on "?"', () => {
    const lifts = (text: string) => talkMotion(planSpeech(text), 'body').keyframes.map((k) => Math.abs(numbers(k.transform)[1]));
    const tilts = (text: string) => talkMotion(planSpeech(text), 'body').keyframes.map((k) => Math.abs(numbers(k.transform)[2]));
    expect(Math.max(...lifts('Asahel is attacking!'))).toBeGreaterThan(3);
    expect(Math.max(...lifts('Asahel is attacking.'))).toBe(0);
    expect(Math.max(...tilts('Is Asahel attacking?'))).toBeGreaterThan(Math.max(...tilts('Asahel is attacking.')));
  });

  it('the head moves more for its size than the body', () => {
    const tilt = (variant: 'head' | 'body') => Math.abs(numbers(leanMotion(variant, 1).keyframes[2].transform)[2]);
    expect(tilt('head')).toBeGreaterThan(tilt('body'));
  });

  it('leans the way he points, and stays leaning', () => {
    const right = numbers(leanMotion('body', 1).keyframes[2].transform)[2];
    const left = numbers(leanMotion('body', -1).keyframes[2].transform)[2];
    expect(right).toBeGreaterThan(0);
    expect(left).toBe(-right);
  });

  it('breathing and every gesture start and end at rest, so nothing jumps', () => {
    for (const move of [BREATH, ...Object.values(GESTURES)]) {
      expectPlayable(move);
      expect(move.keyframes[0].transform).toBe(REST);
      expect(move.keyframes[move.keyframes.length - 1].transform).toBe(REST);
    }
  });

  it('never moves him far: a hop is under a sixth of his height, a tilt under ten degrees', () => {
    const moves = [
      BREATH,
      ...Object.values(GESTURES),
      leanMotion('head', 1),
      ...LINES.map((line) => talkMotion(planSpeech(line), 'head')),
    ];
    for (const move of moves) {
      for (const { transform } of move.keyframes) {
        const [shift, lift, tilt, scaleX, scaleY] = numbers(transform);
        expect(Math.abs(shift)).toBeLessThanOrEqual(6);
        expect(Math.abs(lift)).toBeLessThanOrEqual(16);
        expect(Math.abs(tilt)).toBeLessThanOrEqual(10);
        expect(Math.abs(scaleX - 1)).toBeLessThanOrEqual(0.1);
        expect(Math.abs(scaleY - 1)).toBeLessThanOrEqual(0.1);
      }
    }
  });
});
