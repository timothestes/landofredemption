// The Christmas snowballs (see lib/christmas.ts): what they do that bananas do
// not. Like useBananas, this adds plain elements to the layer laid over
// BaboonyTim and takes them away again. Places and sizes are shares of the layer.

import { FLOOR } from './bananaFall';

export const SNOWBALL = { src: '/learn/snowball.svg', size: 0.14 };

/** The shadow a ball `px` wide throws on him: it shows that the ball is in front of him. */
export const ballShadow = (px: number) => `drop-shadow(0 ${px * 0.14}px ${px * 0.08}px rgb(0 0 0 / 0.5))`;

const BURST_BITS = 11;
const BURST_MS = 520;

/** A snowball breaking up at `x`,`y` (shares of the layer): bits of snow thrown up and out, falling as they fade. */
export function burst(layer: HTMLElement, x: number, y: number) {
  const width = layer.clientWidth;
  for (let i = 0; i < BURST_BITS; i++) {
    const bit = document.createElement('span');
    const size = 0.022 + Math.random() * 0.04;
    Object.assign(bit.style, {
      position: 'absolute',
      left: `${(x - size / 2) * 100}%`,
      top: `${(y - size / 2) * 100}%`,
      width: `${size * 100}%`,
      aspectRatio: '1',
      borderRadius: '46% 54% 38% 62% / 55% 42% 58% 45%',
      background: i % 3 ? '#fff' : '#DCE9F5',
      // Seen on a white page too, without the ball's ink line: outlined bits read as bubbles.
      boxShadow: '0 0 2px 0.5px rgb(110 145 180 / 0.75)',
      pointerEvents: 'none',
    });
    layer.appendChild(bit);
    // A fan from flat left, over the top, to flat right.
    const angle = Math.PI * ((i + Math.random()) / BURST_BITS);
    const reach = (0.12 + Math.random() * 0.14) * width;
    const dx = -Math.cos(angle) * reach;
    const dy = -Math.sin(angle) * reach;
    bit.animate(
      [
        { transform: 'translate(0, 0)', opacity: 1, easing: 'cubic-bezier(0.1, 0.7, 0.4, 1)' },
        { transform: `translate(${dx}px, ${dy}px) rotate(120deg)`, opacity: 1, offset: 0.45, easing: 'ease-in' },
        { transform: `translate(${dx * 1.3}px, ${dy + 0.2 * width}px) rotate(260deg) scale(0.5)`, opacity: 0 },
      ],
      { duration: BURST_MS * (0.8 + Math.random() * 0.4), fill: 'forwards' },
    ).onfinish = () => bit.remove();
  }
}

const THROW_MS = 560;
/** A thrown ball's width as it hits him. Much smaller, and it looks as if it flew on behind him. */
const HIT_SIZE = 0.24;
/** How near the viewer a ball starts: 1 is where he sits. It looks that much bigger there. */
const NEAR = 0.36;
/** How high the throw arcs. */
const LOB = 0.1;
const SPLAT_SIZE = 0.28;
const SPLAT_MS = 1900;

const between = (from: number, to: number) => from + Math.random() * (to - from);

/** An image in the layer with its middle at `x`,`y`. */
function put(layer: HTMLElement, src: string, x: number, y: number, size: number): HTMLImageElement {
  const el = document.createElement('img');
  el.src = src;
  el.alt = '';
  el.draggable = false;
  Object.assign(el.style, {
    position: 'absolute',
    left: `${(x - size / 2) * 100}%`,
    top: `${(y - size / 2) * 100}%`,
    width: `${size * 100}%`,
    maxWidth: 'none',
    aspectRatio: '1',
    pointerEvents: 'none',
    userSelect: 'none',
  });
  layer.appendChild(el);
  return el;
}

/**
 * A snowball thrown at him by the viewer: it leaves low in front of the
 * screen, big, and goes away from the viewer until it hits him. There it
 * bursts, and some of it sticks to him and slides off. `floor` is the ground
 * he is on: where only his head shows, that is what it is thrown at.
 */
export function throwSnowball(layer: HTMLElement, onHit: () => void, floor = FLOOR) {
  const width = layer.clientWidth;
  const x = between(0.34, 0.66);
  const y = between(0.2, floor < FLOOR ? 0.5 : 0.72);
  // How far to the side and below it starts, as seen on the screen.
  const side = between(0.35, 1) * (Math.random() < 0.5 ? -1 : 1);
  const below = between(1, 1.4);

  // At its nearest it is this size, and it is only ever scaled down: scaled up it would blur.
  // It flies over the page and not in the layer: near the viewer it reaches past the page's edges, and would widen it.
  const box = layer.getBoundingClientRect();
  const ball = put(document.body, SNOWBALL.src, 0, 0, 0);
  const size = (HIT_SIZE / NEAR) * width;
  Object.assign(ball.style, {
    position: 'fixed',
    left: `${box.left + x * width - size / 2}px`,
    top: `${box.top + y * width - size / 2}px`,
    width: `${size}px`,
    zIndex: '60',
    filter: ballShadow(size),
  });
  const steps = 28;
  const turn = between(-260, 260);
  const path = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    // Its distance grows evenly. All else on the screen is divided by it, as the eye sees it.
    const away = NEAR + (1 - NEAR) * t;
    const dx = ((side * NEAR * (1 - t)) / away) * width;
    const dy = ((below * NEAR * (1 - t) - LOB * 4 * t * (1 - t)) / away) * width;
    return { transform: `translate(${dx}px, ${dy}px) scale(${NEAR / away}) rotate(${turn * t}deg)` };
  });
  ball.animate(path, { duration: THROW_MS, fill: 'forwards' }).onfinish = () => {
    ball.remove();
    if (!layer.isConnected) return;
    burst(layer, x, y);
    const splat = put(layer, '/learn/snow-splat.svg', x, y, SPLAT_SIZE);
    const lean = between(-25, 25);
    const slid = 0.07 * width;
    splat.animate(
      [
        { transform: `rotate(${lean}deg) scale(0.4)`, opacity: 1, offset: 0, easing: 'cubic-bezier(0.2, 1.6, 0.4, 1)' },
        { transform: `rotate(${lean}deg) scale(1)`, opacity: 1, offset: 0.08 },
        { transform: `rotate(${lean}deg) scale(1)`, opacity: 1, offset: 0.45, easing: 'ease-in' },
        { transform: `translateY(${slid}px) rotate(${lean}deg) scale(0.85, 1)`, opacity: 0, offset: 1 },
      ],
      { duration: SPLAT_MS, fill: 'forwards' },
    ).onfinish = () => splat.remove();
    onHit();
  };
}
