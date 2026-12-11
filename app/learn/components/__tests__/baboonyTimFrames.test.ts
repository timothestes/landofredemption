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
  framesToPreload,
  keepsQuestionFace,
  pickFrame,
  type TimMood,
} from '../baboonyTimFrames';

const PUBLIC_DIR = fileURLToPath(new URL('../../../../public', import.meta.url));
const MOODS: TimMood[] = ['happy', 'question', 'surprised', 'sad', 'angry'];
const idle = { talking: false, mouthOpen: false, eyesClosed: false };

describe('Baboony Tim frames', () => {
  it('every frame the mascot can show is a file under public/', () => {
    expect(BABOONY_TIM_FRAMES.length).toBe(41);
    expect(new Set(BABOONY_TIM_FRAMES).size).toBe(41);
    for (const url of BABOONY_TIM_FRAMES) {
      expect(existsSync(path.join(PUBLIC_DIR, url)), url).toBe(true);
    }
  });

  it('lists what each variant needs loaded', () => {
    expect(baboonyTimFrames('body')).toHaveLength(21);
    expect(baboonyTimFrames('body')).toContain(POINTING_FRAME);
    expect(baboonyTimFrames('head')).toHaveLength(20);
  });

  it('loads only the faces a page asks for, when it asks', () => {
    expect(framesToPreload(['head'])).toEqual(baboonyTimFrames('head'));
    const few = framesToPreload(['head'], ['sad', 'happy']);
    expect(few).toHaveLength(8);
    expect(few.every((url) => /\/head-(sad|happy)-/.test(url))).toBe(true);
    // The face for a tap (eyes shut, mouth open) is one of the happy ones.
    expect(framesToPreload(['head'], ['happy'])).toContain(frameSetFor('head', 'happy').talkBlink);
  });

  it('rests with eyes open and mouth closed in every mood', () => {
    for (const mood of MOODS) {
      expect(pickFrame(frameSetFor('body', mood), idle)).toMatch(/eyes-open-mouth-closed\.webp$/);
    }
    expect(pickFrame(frameSetFor('head', 'happy'), idle)).toMatch(/head-happy-eyes-open-mouth-closed\.webp$/);
  });

  // The pointing pose has one face, a happy one (Tim, 12/09, of "Why would
  // they block with that?": "baboony should have a questioning look").
  it('keeps the questioning face, not the pointing pose, for a question he asks', () => {
    expect(keepsQuestionFace('question', "Philistine Governors, a 2 / 4, can't stop your Hero. Why would they block with that?")).toBe(true);
    expect(keepsQuestionFace('question', 'What will you take? ')).toBe(true);
    // An instruction is said with the same mood, and he points at its card.
    expect(keepsQuestionFace('question', 'Put Samson into battle.')).toBe(false);
    expect(keepsQuestionFace('happy', 'Remember Prayer at Mizpeh?')).toBe(false);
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

  it('every mood talks with its eyes open', () => {
    for (const variant of ['body', 'head'] as const) {
      for (const mood of MOODS) {
        const set = frameSetFor(variant, mood);
        expect(canTalk(set)).toBe(true);
        expect(pickFrame(set, { talking: true, mouthOpen: true, eyesClosed: false })).toMatch(/eyes-open-mouth-open\.webp$/);
        expect(pickFrame(set, { talking: true, mouthOpen: false, eyesClosed: false })).toBe(set.rest);
      }
    }
  });

  it('a pose with no eyes-open talking frame talks with its eyes shut', () => {
    const set = { rest: 'rest', blink: 'blink', talkBlink: 'talkBlink' };
    expect(pickFrame(set, { talking: true, mouthOpen: true, eyesClosed: false })).toBe('talkBlink');
    expect(pickFrame(set, { talking: true, mouthOpen: false, eyesClosed: false })).toBe('blink');
    expect(pickFrame(set, idle)).toBe('rest');
  });
});
