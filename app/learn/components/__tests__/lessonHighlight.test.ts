import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import LessonHighlight, { ringTarget } from '../LessonHighlight';

const area = { left: 0, top: 0, width: 1000, height: 600 };
const joab = { left: 100, top: 400, width: 80, height: 110 };
const sibbechai = { left: 200, top: 400, width: 80, height: 110 };

const draw = (props: Parameters<typeof LessonHighlight>[0]) => renderToStaticMarkup(createElement(LessonHighlight, props));
const rings = (html: string) => html.match(/data-lesson-ring/g)?.length ?? 0;

describe('LessonHighlight', () => {
  it('rings each thing, with the table left bright, on the learner’s move', () => {
    const html = draw({ rects: [joab, sibbechai], dim: false, bounds: area });
    expect(rings(html)).toBe(2);
    expect(html).not.toContain('9999px');
  });

  it('dims the rest of the table round one ring on a line to read', () => {
    expect(draw({ rects: [joab], dim: true, bounds: area })).toContain('9999px');
  });

  it('leaves the table bright round one ring when told not to dim', () => {
    const html = draw({ rects: [joab], dim: false, bounds: area });
    expect(rings(html)).toBe(1);
    expect(html).not.toContain('9999px');
  });

  it('draws nothing with nothing to ring', () => {
    expect(draw({ rects: [], dim: true, bounds: area })).toBe('');
  });
});

describe('ringTarget', () => {
  it('points at a lone ring', () => {
    expect(ringTarget([joab])).toEqual({ target: joab, avoid: [] });
  });

  it('points at none of several rings, so he never picks one, and keeps off them all', () => {
    expect(ringTarget([joab, sibbechai])).toEqual({ target: null, avoid: [joab, sibbechai] });
  });

  it('points at nothing with no ring', () => {
    expect(ringTarget([])).toEqual({ target: null, avoid: [] });
  });
});
