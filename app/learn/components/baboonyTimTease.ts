// BaboonyTim's easter egg, on /learn and in every lesson: what taps on him do.
// Each tap pulls a face, tongue out. Keep tapping and bananas rain down on him, and the first
// to hit him makes him angry, until he is left alone for a while. No React
// here so it can be tested in node.

import { frameSetFor } from './baboonyTimFrames';

/** Taps this close together are one run. */
export const RUN_GAP_MS = 1500;
/** The tap of a run that brings the bananas down. */
export const BANANAS_AT = 6;
/** How long he holds a face. */
export const FACE_MS = 900;
/** How long he keeps his eyes shut after a snowball in them: until the snow has sunk below them. */
export const EYES_SHUT_MS = 3700;
/** Left alone this long, he calms down and the bananas go. */
export const CALM_MS = 5000;
/** The snowball that makes him a snowman. Snow piles up on him over the few before it (see BaboonyTimSnow). */
export const SNOWMAN_AT = 10;
/** A snowman is left alone this long before he shakes the snow off. */
export const SNOWMAN_MS = 8000;
/** Bananas that fall on that tap, and with each tap after. */
export const FIRST_BANANAS = 6;
export const BANANAS_PER_TAP = 2;

/** The face he pulls: eyes screwed shut and mouth open, with TONGUE drawn over it. */
export const FUNNY_FACE = frameSetFor('body', 'happy').talkBlink!;
/** The same face on the head alone. */
export const HEAD_FUNNY_FACE = frameSetFor('head', 'happy').talkBlink!;

/**
 * His tongue, stuck out of FUNNY_FACE's open mouth, as SVG paths in drawing
 * units (the ART_SIZE square). The outline is open at the top, where the
 * tongue goes into his mouth; `groove` is the line down its middle.
 */
export const TONGUE = {
  outline: 'M 468 552 C 467 580, 462 604, 474 618 C 488 632, 512 632, 526 618 C 538 604, 533 580, 532 552',
  groove: 'M 500 572 L 500 604',
};

export interface Teasing {
  /** Taps in the run so far. */
  taps: number;
  lastAtMs: number;
  /** The bananas have started falling. */
  raining: boolean;
}

export const UNTEASED: Teasing = { taps: 0, lastAtMs: -Infinity, raining: false };

/** `face`: he pulls a face. `bananas`: this tap starts the bananas falling. `more`: they were falling already. */
export type TapReaction = 'face' | 'bananas' | 'more';

/** A tap at `atMs`. Only being left alone for CALM_MS stops the bananas again (back to UNTEASED). */
export function tap(was: Teasing, atMs: number): { now: Teasing; reaction: TapReaction } {
  const taps = atMs - was.lastAtMs <= RUN_GAP_MS ? was.taps + 1 : 1;
  const raining = was.raining || taps >= BANANAS_AT;
  return {
    now: { taps, lastAtMs: atMs, raining },
    reaction: was.raining ? 'more' : raining ? 'bananas' : 'face',
  };
}
