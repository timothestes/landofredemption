'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { BANANA_SIZE, BANANA_SRC, atRest, dropBanana, stepBanana, type Banana } from './bananaFall';

/** No more than this many at once: the oldest fades as another falls. */
const MAX_BANANAS = 16;
/** Bananas let go together fall this far apart. */
const STAGGER_MS = 160;
const FADE_MS = 400;

interface Live {
  banana: Banana;
  el: HTMLImageElement;
  fading: boolean;
}

export interface BananaShower {
  /** Lets `count` bananas go from the top of the window, one after another. */
  drop(count: number): void;
  /** Fades out every banana. */
  clear(): void;
}

/**
 * Bananas falling on BaboonyTim. `layer` is an empty box laid exactly over his
 * drawing; the bananas are plain images this adds to it and takes away again,
 * moved by bananaFall each frame, so React never renders them. `onBonk` is
 * called when one lands on his head.
 */
export function useBananas(layer: RefObject<HTMLElement | null>, onBonk: () => void): BananaShower {
  const bonk = useRef(onBonk);
  useEffect(() => {
    bonk.current = onBonk;
  });
  const [shower] = useState(() => makeShower(() => layer.current, () => bonk.current()));
  useEffect(() => () => shower.stop(), [shower]);
  return shower;
}

function makeShower(getLayer: () => HTMLElement | null, onBonk: () => void) {
  let live: Live[] = [];
  let due: number[] = [];
  let frame = 0;
  let lastAt = 0;

  const fade = (b: Live) => {
    if (b.fading) return;
    b.fading = true;
    b.el.style.opacity = '0';
    setTimeout(() => b.el.remove(), FADE_MS);
  };

  // Placed in shares of the layer, which is square, so the bananas stay put if it changes size.
  const place = ({ banana, el }: Live) => {
    el.style.left = `${(banana.x - BANANA_SIZE / 2) * 100}%`;
    el.style.top = `${(banana.y - BANANA_SIZE / 2) * 100}%`;
    el.style.transform = `rotate(${banana.angle}deg)`;
  };

  const spawn = (layer: HTMLElement) => {
    // From just above the top of the window, wherever he is on the page.
    const size = layer.clientWidth || 1;
    const fromY = Math.min(-0.4, -layer.getBoundingClientRect().top / size - BANANA_SIZE);
    const el = document.createElement('img');
    el.src = BANANA_SRC;
    el.alt = '';
    el.draggable = false;
    Object.assign(el.style, {
      position: 'absolute',
      width: `${BANANA_SIZE * 100}%`,
      aspectRatio: '1',
      pointerEvents: 'none',
      userSelect: 'none',
      transition: `opacity ${FADE_MS}ms ease-out`,
    });
    const b: Live = { banana: dropBanana(fromY), el, fading: false };
    place(b);
    layer.appendChild(el);
    live.push(b);
    const standing = live.filter((l) => !l.fading);
    if (standing.length > MAX_BANANAS) fade(standing[0]);
  };

  const tick = (now: number) => {
    const layer = getLayer();
    if (!layer) {
      frame = 0;
      return;
    }
    // A tab in the background gets no frames: carry on from where it was, not from far away.
    const dt = Math.min(1 / 30, (now - lastAt) / 1000);
    lastAt = now;
    while (due.length && due[0] <= now) {
      due.shift();
      spawn(layer);
    }
    for (const b of live) {
      if (atRest(b.banana)) continue;
      const step = stepBanana(b.banana, dt);
      b.banana = step.banana;
      if (step.bonked) onBonk();
      place(b);
    }
    live = live.filter((b) => b.el.isConnected);
    const moving = due.length > 0 || live.some((b) => !atRest(b.banana));
    frame = moving ? requestAnimationFrame(tick) : 0;
  };

  return {
    drop(count: number) {
      const now = performance.now();
      for (let i = 0; i < count; i++) due.push(now + i * STAGGER_MS);
      due.sort((a, b) => a - b);
      if (!frame) {
        lastAt = now;
        frame = requestAnimationFrame(tick);
      }
    },
    clear() {
      live.forEach(fade);
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      due = [];
    },
  };
}
