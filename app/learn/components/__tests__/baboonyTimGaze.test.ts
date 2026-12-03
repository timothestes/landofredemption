import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { ART_SIZE, eyesFor, gazeOffset, pupilOffsets } from '../baboonyTimGaze';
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

describe('BaboonyTim going cross-eyed', () => {
  // Drawn 200px square, 100px from the left of the screen.
  const box = { left: 100, top: 0, width: 200, height: 200 };
  const bridge = { x: 200, y: 83 };

  it('turns each eye in, towards his nose, with the pointer on the bridge of his glasses', () => {
    const [left, right] = pupilOffsets(bridge.x, bridge.y, box);
    expect(left.x).toBeGreaterThan(15);
    expect(right.x).toBe(-left.x);
    expect(left.y).toBeGreaterThan(0);
    expect(right.y).toBe(left.y);
    // Still crossed a little off the middle, up into the frame and down onto the nose.
    expect(pupilOffsets(bridge.x + 8, bridge.y, box)[0]).toEqual(left);
    expect(pupilOffsets(bridge.x, bridge.y - 10, box)[0]).toEqual(left);
    expect(pupilOffsets(bridge.x, bridge.y + 10, box)[0]).toEqual(left);
  });

  it('looks with both eyes together anywhere else', () => {
    for (const [x, y] of [
      [bridge.x + 16, bridge.y],
      [bridge.x, bridge.y + 20],
      [2000, bridge.y],
    ]) {
      const [left, right] = pupilOffsets(x, y, box);
      expect(right).toEqual(left);
      const gaze = gazeOffset(x - bridge.x, y - bridge.y);
      expect(left.x).toBeCloseTo(gaze.x);
      expect(left.y).toBeCloseTo(gaze.y);
    }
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
