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
const MOODS: TimMood[] = ['excited', 'question', 'surprised', 'sad', 'happy'];
const idle = { talking: false, mouthOpen: false, eyesClosed: false };

describe('Baboony Tim frames', () => {
  it('every frame the mascot can show is a file under public/', () => {
    expect(BABOONY_TIM_FRAMES.length).toBe(42);
    expect(new Set(BABOONY_TIM_FRAMES).size).toBe(42);
    for (const url of BABOONY_TIM_FRAMES) {
      expect(existsSync(path.join(PUBLIC_DIR, url)), url).toBe(true);
    }
  });

  it('lists what each variant needs loaded', () => {
    expect(baboonyTimFrames('body')).toHaveLength(20);
    expect(baboonyTimFrames('body')).toContain(POINTING_FRAME);
    expect(baboonyTimFrames('head')).toHaveLength(18);
    expect(baboonyTimFrames('standing')).toHaveLength(4);
  });

  it('rests with eyes open and mouth closed in every mood', () => {
    for (const mood of MOODS) {
      expect(pickFrame(frameSetFor('body', mood), idle)).toMatch(/eyes-open-mouth-closed\.webp$/);
    }
    expect(pickFrame(frameSetFor('head', 'happy'), idle)).toMatch(/head-happy-eyes-open\.webp$/);
  });

  it('opens and shuts the mouth while talking, and blinks in both', () => {
    const set = frameSetFor('body', 'excited');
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
    const set = frameSetFor('body', 'happy');
    expect(set.talk).toBeUndefined();
    expect(pickFrame(set, { talking: true, mouthOpen: true, eyesClosed: false })).toBe(set.talkBlink);
    expect(pickFrame(set, { talking: true, mouthOpen: false, eyesClosed: false })).toBe(set.blink);
    expect(pickFrame(set, idle)).toBe(set.rest);
  });

  it('the happy head has one mouth: it blinks but does not talk', () => {
    const set = frameSetFor('head', 'happy');
    expect(canTalk(set)).toBe(false);
    expect(pickFrame(set, { talking: true, mouthOpen: true, eyesClosed: false })).toBe(set.rest);
    expect(pickFrame(set, { talking: true, mouthOpen: true, eyesClosed: true })).toBe(set.blink);
  });

  it('the standing pose ignores mood', () => {
    expect(frameSetFor('standing', 'sad')).toBe(frameSetFor('standing', 'excited'));
  });
});
