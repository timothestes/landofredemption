import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { FRAME_SIZE, frameSetFor } from '../baboonyTimFrames';
import { ART_SIZE, HEAD_ART } from '../baboonyTimGaze';
import { FUNNY_FACE, HEAD_FUNNY_FACE, RUN_GAP_MS, BANANAS_AT, TONGUE, UNTEASED, tap, type TapReaction, type Teasing } from '../baboonyTimTease';

const PUBLIC_DIR = fileURLToPath(new URL('../../../../public', import.meta.url));

/** Taps at the given times, from UNTEASED: what he does at each. */
function taps(times: number[]): { reactions: TapReaction[]; last: Teasing } {
  let state = UNTEASED;
  const reactions = times.map((atMs) => {
    const { now, reaction } = tap(state, atMs);
    state = now;
    return reaction;
  });
  return { reactions, last: state };
}

describe('tapping BaboonyTim', () => {
  it('pulls a face at each tap, until enough taps in a run bring the bananas down', () => {
    const times = Array.from({ length: BANANAS_AT + 2 }, (_, i) => i * 500);
    const { reactions, last } = taps(times);
    expect(reactions.slice(0, BANANAS_AT - 1)).toEqual(Array(BANANAS_AT - 1).fill('face'));
    expect(reactions[BANANAS_AT - 1]).toBe('bananas');
    expect(reactions.slice(BANANAS_AT)).toEqual(['more', 'more']);
    expect(last.raining).toBe(true);
  });

  it('starts a new run after a pause, so slow taps never bring the bananas', () => {
    const times = Array.from({ length: BANANAS_AT * 2 }, (_, i) => i * (RUN_GAP_MS + 1));
    const { reactions, last } = taps(times);
    expect(reactions.every((r) => r === 'face')).toBe(true);
    expect(last.taps).toBe(1);
  });

  it('keeps the bananas coming through a pause in the tapping', () => {
    const times = Array.from({ length: BANANAS_AT }, (_, i) => i * 500);
    const { last } = taps([...times, times[BANANAS_AT - 1] + RUN_GAP_MS * 2]);
    expect(last.raining).toBe(true);
  });
});

describe('his tongue', () => {
  // Fails when the face is exported again with the mouth somewhere else.
  it('comes out of the open mouth in the drawing', async () => {
    const data = await sharp(path.join(PUBLIC_DIR, FUNNY_FACE))
      .resize(ART_SIZE, ART_SIZE)
      .ensureAlpha()
      .raw()
      .toBuffer();
    const light = (x: number, y: number) => data[(Math.round(y) * ART_SIZE + Math.round(x)) * 4];
    const n = TONGUE.outline.match(/-?\d+(\.\d+)?/g)!.map(Number);
    const [x0, y0, x1, y1] = [n[0], n[1], n[n.length - 2], n[n.length - 1]];
    // Both ends of the outline, and between them, are inside the dark of the mouth.
    expect(light(x0, y0)).toBeLessThan(60);
    expect(light(x1, y1)).toBeLessThan(60);
    expect(light((x0 + x1) / 2, (y0 + y1) / 2)).toBeLessThan(60);
  });
});

describe('the head alone, as a phone draws him', () => {
  it('is the window of the body drawing that HEAD_ART says it is', async () => {
    const size = FRAME_SIZE.head;
    const pixels = (img: ReturnType<typeof sharp>) => img.flatten({ background: '#fff' }).greyscale().raw().toBuffer();
    const k = FRAME_SIZE.body.width / ART_SIZE;
    const [head, body] = await Promise.all([
      pixels(sharp(path.join(PUBLIC_DIR, frameSetFor('head', 'happy').rest))),
      pixels(
        sharp(path.join(PUBLIC_DIR, frameSetFor('body', 'happy').rest))
          .extract({
            left: Math.round(HEAD_ART.left * k),
            top: Math.round(HEAD_ART.top * k),
            width: Math.round(HEAD_ART.width * k),
            height: Math.round(HEAD_ART.height * k),
          })
          .resize(size.width, size.height, { fit: 'fill' }),
      ),
    ]);
    const off = head.reduce((sum, v, i) => sum + Math.abs(v - body[i]), 0) / head.length;
    expect(off).toBeLessThan(20);
  });

  it('pulls the same face, with the mouth open for the tongue', () => {
    expect(HEAD_FUNNY_FACE).toBe(frameSetFor('head', 'happy').talkBlink);
  });
});
