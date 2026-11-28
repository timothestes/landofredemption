import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { ART_SIZE, eyesFor, gazeOffset } from '../baboonyTimGaze';
import { POINTING_FRAME, frameSetFor } from '../baboonyTimFrames';

const PUBLIC_DIR = fileURLToPath(new URL('../../../../public', import.meta.url));
const happy = frameSetFor('body', 'happy');
const drawn = [happy.rest, happy.talk!, POINTING_FRAME];

describe("BaboonyTim's gaze", () => {
  it('looks straight out of the drawing with the pointer between his eyes', () => {
    expect(gazeOffset(0, 0)).toEqual({ x: 0, y: 0 });
  });

  it('turns fully towards a far pointer, further sideways than up and down', () => {
    expect(gazeOffset(2000, 0)).toEqual({ x: 15, y: 0 });
    expect(gazeOffset(-2000, 0)).toEqual({ x: -15, y: 0 });
    expect(gazeOffset(0, -2000)).toEqual({ x: 0, y: -13 });
    expect(gazeOffset(0, 2000)).toEqual({ x: 0, y: 13 });
  });

  it('turns part of the way for a near pointer', () => {
    expect(gazeOffset(130, 0)).toEqual({ x: 7.5, y: 0 });
  });
});

describe("BaboonyTim's eyes", () => {
  it('has the same eyes for the resting and talking faces', () => {
    expect(eyesFor(happy.rest)).not.toBeNull();
    expect(eyesFor(happy.talk!)).toBe(eyesFor(happy.rest));
  });

  it('has its own eyes for the pointing pose', () => {
    expect(eyesFor(POINTING_FRAME)).not.toBeNull();
    expect(eyesFor(POINTING_FRAME)).not.toBe(eyesFor(happy.rest));
  });

  it('draws no eyes over a face with them shut, or one that has not been measured', () => {
    expect(eyesFor(happy.blink!)).toBeNull();
    expect(eyesFor(happy.talkBlink!)).toBeNull();
    expect(eyesFor(frameSetFor('body', 'question').rest)).toBeNull();
    expect(eyesFor(frameSetFor('head', 'happy').rest)).toBeNull();
  });

  // Fails when a drawing is exported again with the eyes somewhere else.
  it.each(drawn)('lines up with the drawing in %s', async (frame) => {
    const data = await sharp(path.join(PUBLIC_DIR, frame))
      .resize(ART_SIZE, ART_SIZE)
      .ensureAlpha()
      .raw()
      .toBuffer();
    const light = (x: number, y: number) => data[(Math.round(y) * ART_SIZE + Math.round(x)) * 4];
    const eyes = eyesFor(frame)!;
    expect(eyes).toHaveLength(2);
    for (const { pupil, glint, outline } of eyes) {
      expect(light(pupil.cx, pupil.cy)).toBeLessThan(130);
      expect(light(glint.cx, glint.cy)).toBeGreaterThan(220);
      // White shows beside the pupil, on the side away from the nose.
      const points = outline.split(' ').map((p) => p.split(',').map(Number));
      const xs = points.map(([x]) => x);
      const outer = pupil.cx < ART_SIZE / 2 ? Math.min(...xs) : Math.max(...xs);
      const edge = pupil.cx + Math.sign(outer - pupil.cx) * pupil.rx;
      expect(light((outer + edge) / 2, pupil.cy)).toBeGreaterThan(220);
    }
  });
});
