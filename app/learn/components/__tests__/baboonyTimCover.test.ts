import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import BaboonyTimHands from '../BaboonyTimHands';
import { armTransform, partingTransform, type TimCover } from '../baboonyTimCover';
import { frameSetFor } from '../baboonyTimFrames';
import { ART_SIZE, eyesFor } from '../baboonyTimGaze';

/**
 * The hands as BaboonyTimHands draws them over the full-body frame, one pixel
 * to a drawing unit: `inked(x, y)` says whether a point of the drawing is
 * under them.
 */
async function drawHands(cover: TimCover | null) {
  const svg = renderToStaticMarkup(createElement(BaboonyTimHands, { cover, eased: false }))
    // The renderer here knows SVG transform attributes, not CSS transforms.
    .replace(/style="transform:([^";]*)[^"]*"/g, (_, t: string) => `transform="${t.replace(/px|deg/g, '').replace(/,/g, ' ')}"`)
    .replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${ART_SIZE}" height="${ART_SIZE}" `);
  const data = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
  const alpha = (x: number, y: number) => data[(Math.round(y) * ART_SIZE + Math.round(x)) * 4 + 3];
  return { inked: (x: number, y: number) => alpha(x, y) > 200, any: () => data.some((v, i) => i % 4 === 3 && v > 0) };
}

const [leftEye, rightEye] = eyesFor(frameSetFor('body', 'happy').rest)!;
const corners = (outline: string) => outline.split(' ').map((p) => p.split(',').map(Number) as [number, number]);

describe("BaboonyTim's hands over his eyes", () => {
  it('hides every part of both eyes', async () => {
    const hands = await drawHands('eyes');
    for (const eye of [leftEye, rightEye]) {
      for (const [x, y] of corners(eye.outline)) expect(hands.inked(x, y), `${x},${y}`).toBe(true);
      expect(hands.inked(eye.pupil.cx, eye.pupil.cy)).toBe(true);
    }
  });

  it('shows one pupil, and some white beside it, when he peeks', async () => {
    const hands = await drawHands('peek');
    expect(hands.inked(leftEye.pupil.cx, leftEye.pupil.cy)).toBe(false);
    expect(hands.inked(leftEye.glint.cx, leftEye.glint.cy)).toBe(false);
    // A patch of the white of that eye shows too, or the gap would read as a black hole.
    const outline = corners(leftEye.outline);
    const inEye = (x: number, y: number) =>
      outline.reduce((inside, [x1, y1], i) => {
        const [x2, y2] = outline[(i + 1) % outline.length];
        return y1 > y !== y2 > y && x < x1 + ((y - y1) / (y2 - y1)) * (x2 - x1) ? !inside : inside;
      }, false);
    const { cx, cy, rx, ry } = leftEye.pupil;
    let white = 0;
    for (let x = 380; x < 470; x++) {
      for (let y = 365; y < 460; y++) {
        const inPupil = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
        if (inEye(x, y) && !inPupil && !hands.inked(x, y)) white++;
      }
    }
    expect(white).toBeGreaterThan(100);
    // The other eye stays covered.
    for (const [x, y] of corners(rightEye.outline)) expect(hands.inked(x, y), `${x},${y}`).toBe(true);
  });

  it('is out of the frame altogether when his hands are down', async () => {
    expect((await drawHands(null)).any()).toBe(false);
  });

  it('moves between its poses by the same transform functions, so the browser can ease them', () => {
    const shape = (transform: string) => transform.replace(/-?\d+(\.\d+)?/g, 'n');
    for (const cover of ['eyes', 'peek'] as const) {
      expect(shape(armTransform(cover))).toBe(shape(armTransform(null)));
      expect(shape(partingTransform(cover))).toBe(shape(partingTransform(null)));
    }
  });
});
