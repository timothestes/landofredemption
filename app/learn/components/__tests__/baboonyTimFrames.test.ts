import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  BABOONY_TIM_FRAMES,
  POINTING_FRAME,
  baboonyTimFrames,
  canTalk,
  frameSetFor,
  pickFrame,
  type TimMood,
} from '../baboonyTimFrames';

const PUBLIC_DIR = fileURLToPath(new URL('../../../../public', import.meta.url));
const MOODS: TimMood[] = ['happy', 'question', 'surprised', 'sad'];
const idle = { talking: false, mouthOpen: false, eyesClosed: false };

describe('Baboony Tim frames', () => {
  it('every frame the mascot can show is a file under public/', () => {
    expect(BABOONY_TIM_FRAMES.length).toBe(31);
    expect(new Set(BABOONY_TIM_FRAMES).size).toBe(31);
    for (const url of BABOONY_TIM_FRAMES) {
      expect(existsSync(path.join(PUBLIC_DIR, url)), url).toBe(true);
    }
  });

  it('lists what each variant needs loaded', () => {
    expect(baboonyTimFrames('body')).toHaveLength(16);
    expect(baboonyTimFrames('body')).toContain(POINTING_FRAME);
    expect(baboonyTimFrames('head')).toHaveLength(15);
  });

  it('rests with eyes open and mouth closed in every mood', () => {
    for (const mood of MOODS) {
      expect(pickFrame(frameSetFor('body', mood), idle)).toMatch(/eyes-open-mouth-closed\.webp$/);
    }
    expect(pickFrame(frameSetFor('head', 'happy'), idle)).toMatch(/head-happy-eyes-open-mouth-closed\.webp$/);
  });

  it('has no excited face', () => {
    expect(BABOONY_TIM_FRAMES.filter((url) => url.includes('excited'))).toEqual([]);
  });

  it('opens and shuts the mouth while talking, and blinks in both', () => {
    const set = frameSetFor('body', 'question');
    expect(pickFrame(set, { talking: true, mouthOpen: true, eyesClosed: false })).toBe(set.talk);
    expect(pickFrame(set, { talking: true, mouthOpen: false, eyesClosed: false })).toBe(set.rest);
    expect(pickFrame(set, { talking: true, mouthOpen: true, eyesClosed: true })).toBe(set.talkBlink);
    expect(pickFrame(set, { talking: false, mouthOpen: false, eyesClosed: true })).toBe(set.blink);
  });

  it('never shows an open mouth when he is not talking', () => {
    for (const mood of MOODS) {
      const frame = pickFrame(frameSetFor('body', mood), { talking: false, mouthOpen: true, eyesClosed: false });
      expect(frame).toMatch(/mouth-closed\.webp$/);
    }
  });

  it('happy talks with its eyes shut, so the eyes do not flicker with the mouth', () => {
    for (const variant of ['body', 'head'] as const) {
      const set = frameSetFor(variant, 'happy');
      expect(canTalk(set)).toBe(true);
      expect(set.talk).toBeUndefined();
      expect(pickFrame(set, { talking: true, mouthOpen: true, eyesClosed: false })).toBe(set.talkBlink);
      expect(pickFrame(set, { talking: true, mouthOpen: false, eyesClosed: false })).toBe(set.blink);
      expect(pickFrame(set, idle)).toBe(set.rest);
    }
  });
});
