'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { CHRISTMAS } from '@/lib/christmas';
import { BANANA_SIZE, BANANA_SRC, atRest, dropBanana, dropOnHead, stepBanana, type Banana } from './bananaFall';

/** No more than this many at once: the oldest fades as another falls. */
const MAX_BANANAS = 16;
/** Bananas let go together fall this far apart. */
const STAGGER_MS = 160;
const FADE_MS = 400;

/** At Christmas snowballs fall in place of bananas, and one that hits his head bursts. */
const ITEM = CHRISTMAS ? { src: '/learn/snowball.svg', size: 0.14 } : { src: BANANA_SRC, size: BANANA_SIZE };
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

interface Live {
  banana: Banana;
  el: HTMLImageElement;
  fading: boolean;
}

export interface BananaShower {
  /**
   * Lets `count` bananas go from the top of the window, one after another.
   * With `firstOnHead`, the first is let go straight over his head.
   */
  drop(count: number, firstOnHead?: boolean): void;
  /** Fades out every banana, and lets go of no more. */
  clear(): void;
}

/**
 * Bananas falling on BaboonyTim. `layer` is an empty box laid exactly over his
 * whole drawing (even where only its head shows); the bananas are plain images
 * this adds to it and takes away again, moved by bananaFall each frame, so
 * React never renders them. `onBonk` is called when one lands on his head.
 * `floor` is the ground they come to rest on (bananaFall's FLOOR by default).
 */
export function useBananas(layer: RefObject<HTMLElement | null>, onBonk: () => void, floor?: number): BananaShower {
  const latest = useRef({ onBonk, floor });
  useEffect(() => {
    latest.current = { onBonk, floor };
  });
  const [shower] = useState(() =>
    makeShower(() => layer.current, () => latest.current.onBonk(), () => latest.current.floor),
  );
  useEffect(() => () => shower.stop(), [shower]);
  return shower;
}

function makeShower(getLayer: () => HTMLElement | null, onBonk: () => void, getFloor: () => number | undefined) {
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
    el.style.left = `${(banana.x - ITEM.size / 2) * 100}%`;
    el.style.top = `${(banana.y - ITEM.size / 2) * 100}%`;
    el.style.transform = `rotate(${banana.angle}deg)`;
  };

  const spawn = (layer: HTMLElement, onHead: boolean) => {
    // From just above the top of the window, wherever he is on the page.
    const size = layer.clientWidth || 1;
    const fromY = Math.min(-0.4, -layer.getBoundingClientRect().top / size - BANANA_SIZE);
    const el = document.createElement('img');
    el.src = ITEM.src;
    el.alt = '';
    el.draggable = false;
    Object.assign(el.style, {
      position: 'absolute',
      width: `${ITEM.size * 100}%`,
      aspectRatio: '1',
      pointerEvents: 'none',
      userSelect: 'none',
      transition: `opacity ${FADE_MS}ms ease-out`,
    });
    const b: Live = { banana: onHead ? dropOnHead(fromY) : dropBanana(fromY), el, fading: false };
    if (CHRISTMAS) Object.assign(b.banana, { angle: 0, spin: 0 });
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
      if (CHRISTMAS) {
        // A ball has no ends to rock on.
        Object.assign(b.banana, { angle: 0, spin: 0 });
        if (step.bonked) {
          burst(layer, b.banana.x, b.banana.y);
          b.el.remove();
        }
      }
      place(b);
    }
    live = live.filter((b) => b.el.isConnected);
    const moving = due.length > 0 || live.some((b) => !atRest(b.banana));
    frame = moving ? requestAnimationFrame(tick) : 0;
  };

  return {
    drop(count: number, firstOnHead = false) {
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
