'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { CHRISTMAS } from '@/lib/christmas';
import { makeThrower } from './snowballs';
import { BANANA_SIZE, BANANA_SRC, atRest, dropBanana, dropOnHead, stepBanana, type Banana } from './bananaFall';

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
  /**
   * Lets `count` bananas go from the top of the window, one after another.
   * With `firstOnHead`, the first is let go straight over his head. `at` is
   * where he was tapped, in the window: one snowball is thrown there, whatever
   * the `count`.
   */
  drop(count: number, at: { x: number; y: number }, firstOnHead?: boolean): void;
  /** Fades out every banana, and lets go of no more. */
  clear(): void;
  /** Ends it at once, for when he goes. */
  stop(): void;
}

/**
 * Bananas falling on BaboonyTim. `layer` is an empty box laid exactly over his
 * whole drawing (even where only its head shows); the bananas are plain images
 * this adds to it and takes away again, moved by bananaFall each frame, so
 * React never renders them. `onBonk` is called when one lands on his head.
 * `floor` is the ground they come to rest on (bananaFall's FLOOR by default).
 *
 * At Christmas snowballs are thrown at him instead (see makeThrower). `onBonk`
 * is then called wherever one hits him, and `onEyes` when it gets him in the eyes.
 */
export function useBananas(
  layer: RefObject<HTMLElement | null>,
  onBonk: () => void,
  onEyes: () => void,
  floor?: number,
): BananaShower {
  const latest = useRef({ onBonk, onEyes, floor });
  useEffect(() => {
    latest.current = { onBonk, onEyes, floor };
  });
  const [shower] = useState(() => {
    const getLayer = () => layer.current;
    const bonk = () => latest.current.onBonk();
    const getFloor = () => latest.current.floor;
    return CHRISTMAS
      ? makeThrower(getLayer, bonk, () => latest.current.onEyes(), getFloor)
      : makeShower(getLayer, bonk, getFloor);
  });
  useEffect(() => () => shower.stop(), [shower]);
  return shower;
}

function makeShower(getLayer: () => HTMLElement | null, onBonk: () => void, getFloor: () => number | undefined): BananaShower {
  let live: Live[] = [];
  let due: { at: number; onHead: boolean }[] = [];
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

  const spawn = (layer: HTMLElement, onHead: boolean) => {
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
    const b: Live = { banana: onHead ? dropOnHead(fromY) : dropBanana(fromY), el, fading: false };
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
    while (due.length && due[0].at <= now) {
      spawn(layer, due.shift()!.onHead);
    }
    for (const b of live) {
      if (atRest(b.banana)) continue;
      const step = stepBanana(b.banana, dt, getFloor());
      b.banana = step.banana;
      if (step.bonked) onBonk();
      place(b);
    }
    live = live.filter((b) => b.el.isConnected);
    const moving = due.length > 0 || live.some((b) => !atRest(b.banana));
    frame = moving ? requestAnimationFrame(tick) : 0;
  };

  return {
    drop(count, _at, firstOnHead = false) {
      const now = performance.now();
      for (let i = 0; i < count; i++) due.push({ at: now + i * STAGGER_MS, onHead: firstOnHead && i === 0 });
      due.sort((a, b) => a.at - b.at);
      if (!frame) {
        lastAt = now;
        frame = requestAnimationFrame(tick);
      }
    },
    clear() {
      due = [];
      live.forEach(fade);
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      due = [];
    },
  };
}
