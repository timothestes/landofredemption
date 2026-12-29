// The Christmas snowballs (see lib/christmas.ts), thrown at BaboonyTim where
// bananas would fall on him. Like useBananas, this adds plain elements to the
// layer laid over him and takes them away again. Places and sizes are shares of
// the layer.

import { FLOOR, HEAD } from './bananaFall';
import { LOOK_FROM } from './baboonyTimGaze';
import type { BananaShower } from './useBananas';

const SNOWBALL_SRC = '/learn/snowball.svg';
const SPLAT_SRC = '/learn/snow-splat.svg';

/** The shadow a ball `px` wide throws on him: it shows that the ball is in front of him. */
const ballShadow = (px: number) => `drop-shadow(0 ${px * 0.14}px ${px * 0.08}px rgb(0 0 0 / 0.5))`;

const BURST_BITS = 11;
const BURST_MS = 520;

/** A snowball breaking up at `x`,`y` (shares of the layer): bits of snow thrown up and out, falling as they fade. */
function burst(layer: HTMLElement, x: number, y: number) {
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
/** The snow on him slowly mushes down: it sinks this far, flatter and wider, and is gone. */
const SPLAT_MS = 4200;
const SLUMP = 0.24;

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

interface Point {
  x: number;
  y: number;
}

/** Where he is in his drawing, as fat lines: from, to, and how far each side. */
const HIM: { from: Point; to: Point; r: number }[] = [
  { from: { x: 0.52, y: 0.14 }, to: { x: 0.52, y: 0.14 }, r: 0.09 }, // his hat
  { from: HEAD, to: HEAD, r: HEAD.r },
  { from: { x: 0.5, y: 0.6 }, to: { x: 0.5, y: 0.77 }, r: 0.14 }, // his body
  { from: { x: 0.2, y: 0.86 }, to: { x: 0.8, y: 0.86 }, r: 0.04 }, // his legs and feet
];
/** A ball's middle hits no nearer the ground than this where his feet are out of sight. */
const ABOVE_CUT = 0.1;

/** The place on him nearest to `at`: a ball aimed past him would burst in the air. */
export function nearestOnHim(at: Point, floor = FLOOR): Point {
  let best = at;
  let bestGap = Infinity;
  for (const { from, to, r } of HIM) {
    const [lx, ly] = [to.x - from.x, to.y - from.y];
    const along = Math.min(1, Math.max(0, ((at.x - from.x) * lx + (at.y - from.y) * ly) / (lx * lx + ly * ly || 1)));
    const [cx, cy] = [from.x + lx * along, from.y + ly * along];
    const distance = Math.hypot(at.x - cx, at.y - cy);
    const gap = Math.max(0, distance - r);
    if (gap >= bestGap) continue;
    bestGap = gap;
    const pull = gap ? r / distance : 1;
    best = { x: cx + (at.x - cx) * pull, y: cy + (at.y - cy) * pull };
  }
  return floor < FLOOR ? { x: best.x, y: Math.min(best.y, floor - ABOVE_CUT) } : best;
}

/** Whether a ball that hits him at `at` gets him in the eyes. */
export function hitsEyes(at: Point): boolean {
  return ((at.x - LOOK_FROM.x) / 0.17) ** 2 + ((at.y - LOOK_FROM.y) / 0.09) ** 2 <= 1;
}

/** A ball in the air drifts after the pointer: it closes most of the distance in this long. */
const DRIFT_MS = 420;
/** How far a ball may hit from where it is aimed, each way. */
const SCATTER = 0.05;
/** He sees a ball coming at his eyes this far into its flight (0 to 1), and shuts them. */
const FLINCH_AT = 0.72;

interface Flying {
  el: HTMLImageElement;
  /** When it left, by the frame clock. */
  from: number;
  /** How far to the side of the aim and below it it starts, as seen on the screen. */
  side: number;
  below: number;
  turn: number;
  /** Where it will hit him. */
  aim: Point;
  flinched: boolean;
}

/**
 * Snowballs thrown at him by the viewer, one for each tap. Each leaves low in
 * front of the screen, big, and goes away from the viewer until it hits him.
 * There it bursts, and some of it sticks to him and mushes down. Each is aimed
 * where he was tapped, and in the air it drifts after the mouse. `getFloor`
 * gives the ground he is on: where only his head shows, that is what they are
 * thrown at. `onHit` is called as one hits him, and `onEyes` just before one
 * gets him in the eyes.
 */
export function makeThrower(
  getLayer: () => HTMLElement | null,
  onHit: () => void,
  onEyes: () => void,
  getFloor: () => number | undefined,
): BananaShower {
  let flying: Flying[] = [];
  /** The snow splattered on him. */
  let splats: HTMLElement[] = [];
  let frame = 0;
  let lastAt = 0;
  /** The pointer, in the window. */
  let pointer: Point = { x: 0, y: 0 };

  const follow = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') pointer = { x: e.clientX, y: e.clientY };
  };

  /** Where the pointer is on him, his layer being at `box`. */
  const aimIn = (box: DOMRect) =>
    nearestOnHim({ x: (pointer.x - box.left) / (box.width || 1), y: (pointer.y - box.top) / (box.width || 1) }, getFloor());

  const launch = (now: number, at: Point) => {
    // Loaded by the time the first ball lands.
    new Image().src = SPLAT_SRC;
    const el = put(document.body, SNOWBALL_SRC, 0, 0, 0);
    // It flies over the page and not in the layer: near the viewer it reaches past the page's edges, and would widen it.
    Object.assign(el.style, { position: 'fixed', left: '0', top: '0', zIndex: '60', willChange: 'transform' });
    flying.push({
      el,
      from: now,
      side: between(0.35, 1) * (Math.random() < 0.5 ? -1 : 1),
      below: between(1, 1.4),
      turn: between(-260, 260),
      aim: { x: at.x + between(-SCATTER, SCATTER), y: at.y + between(-SCATTER, SCATTER) },
      flinched: false,
    });
  };

  const land = (layer: HTMLElement, { x, y }: Point) => {
    burst(layer, x, y);
    const splat = put(layer, SPLAT_SRC, x, y, SPLAT_SIZE);
    splats = [...splats.filter((s) => s.isConnected), splat];
    const lean = between(-25, 25);
    // It slumps down him, but not into the ground.
    const slump = Math.min(SLUMP, Math.max(0.02, (getFloor() ?? FLOOR) - y - 0.05)) * layer.clientWidth;
    const mush = (down: number, wide: number, tall: number) =>
      `translateY(${down * slump}px) scale(${wide}, ${tall}) rotate(${lean}deg)`;
    splat.animate(
      [
        { transform: mush(0, 0.4, 0.4), opacity: 1, offset: 0, easing: 'cubic-bezier(0.2, 1.6, 0.4, 1)' },
        { transform: mush(0, 1, 1), opacity: 1, offset: 0.04, easing: 'ease-in' },
        { transform: mush(0.3, 1.06, 0.86), opacity: 1, offset: 0.4, easing: 'linear' },
        { transform: mush(0.8, 1.16, 0.6), opacity: 1, offset: 0.8, easing: 'linear' },
        { transform: mush(1, 1.2, 0.4), opacity: 0, offset: 1 },
      ],
      { duration: SPLAT_MS, fill: 'forwards' },
    ).onfinish = () => splat.remove();
    onHit();
  };

  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    flying.forEach((ball) => ball.el.remove());
    flying = [];
    window.removeEventListener('pointermove', follow);
  };

  const tick = (now: number) => {
    const layer = getLayer();
    if (!layer) {
      stop();
      return;
    }
    const box = layer.getBoundingClientRect();
    const width = box.width || 1;
    const wanted = aimIn(box);
    const closer = 1 - Math.exp(-(now - lastAt) / DRIFT_MS);
    lastAt = now;

    for (const ball of flying) {
      const t = (now - ball.from) / THROW_MS;
      const at = ball.aim;
      at.x += (wanted.x - at.x) * closer;
      at.y += (wanted.y - at.y) * closer;
      if (t >= FLINCH_AT && !ball.flinched && hitsEyes(at)) {
        ball.flinched = true;
        onEyes();
      }
      if (t >= 1) {
        ball.el.remove();
        land(layer, at);
        continue;
      }
      // Its distance grows evenly. All else on the screen is divided by it, as the eye sees it.
      const away = NEAR + (1 - NEAR) * t;
      const x = at.x + (ball.side * NEAR * (1 - t)) / away;
      const y = at.y + (ball.below * NEAR * (1 - t) - LOB * 4 * t * (1 - t)) / away;
      // At its nearest it is this size, and it is only ever scaled down: scaled up it would blur.
      const size = (HIT_SIZE / NEAR) * width;
      Object.assign(ball.el.style, {
        width: `${size}px`,
        filter: ballShadow(size),
        transform: `translate(${box.left + x * width - size / 2}px, ${box.top + y * width - size / 2}px) scale(${NEAR / away}) rotate(${ball.turn * t}deg)`,
      });
    }
    flying = flying.filter((ball) => ball.el.isConnected);
    if (flying.length) frame = requestAnimationFrame(tick);
    else stop();
  };

  return {
    drop(_count, at) {
      const layer = getLayer();
      if (!layer) return;
      pointer = at;
      const now = performance.now();
      launch(now, aimIn(layer.getBoundingClientRect()));
      if (frame) return;
      lastAt = now;
      window.addEventListener('pointermove', follow);
      frame = requestAnimationFrame(tick);
    },
    // Those in the air still land.
    clear() {
      for (const splat of splats) {
        splat.animate([{ opacity: 0 }], { duration: 250, fill: 'forwards' }).onfinish = () => splat.remove();
      }
      splats = [];
    },
    stop,
  };
}
