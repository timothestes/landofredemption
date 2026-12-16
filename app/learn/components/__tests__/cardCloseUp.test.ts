import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { CardPart } from '../../lessons/types';
import CardCloseUp from '../CardCloseUp';
import { CARD_PARTS, layOutCloseUp } from '../closeUpLayout';
import { OVERLAY_SELECTOR } from '../lessonArrowKey';

const table = { left: 0, top: 48, width: 1152, height: 852 };
const draw = (part: CardPart) =>
  renderToStaticMarkup(
    createElement(CardCloseUp, {
      src: '/learn/cards/tola.jpg', name: 'Tola', part, card: layOutCloseUp(table, false).card, dim: table, shield: table,
    }),
  );
const parts = Object.keys(CARD_PARTS) as CardPart[];

describe('a card close up', () => {
  it('lights a different place for each part, and changes nothing else', () => {
    // Every light has its own place; with them taken out, the rest is the same.
    const lights = (html: string) => html.match(/<div data-card-part.*?<\/div>/g)!;
    const rest = (html: string) =>
      lights(html).reduce((left, light) => left.replace(light, ''), html).replace(/data-card-close-up="\w+"/, '');
    expect(new Set(parts.map((p) => lights(draw(p)).join(''))).size).toBe(parts.length);
    expect(new Set(parts.map((p) => rest(draw(p)))).size).toBe(1);
  });

  it('is not one of the windows that switch the arrow keys off', () => {
    const html = draw('whole');
    for (const mark of OVERLAY_SELECTOR.match(/data-[\w-]+/g)!) expect(html).not.toContain(mark);
  });

  it('moves only for a learner who has not turned motion down', () => {
    const css = draw('icon').match(/<style>([^]*?)<\/style>/)![1];
    const outside = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{[^]*?\n\}/, '');
    expect(css).toContain('transition:');
    expect(outside).not.toMatch(/transition:|animation:/);
  });
});
