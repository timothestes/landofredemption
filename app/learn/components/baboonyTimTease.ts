// The /learn page's easter egg: what taps on BaboonyTim do. Each tap pulls a
// face, tongue out. Keep tapping and he turns sad, until he is left alone for a
// while. No React here so it can be tested in node.

import { frameSetFor } from './baboonyTimFrames';

/** Taps this close together are one run. */
export const RUN_GAP_MS = 1500;
/** The tap of a run that makes him sad. */
export const SAD_AT = 6;
/** How long he holds a face. */
export const FACE_MS = 900;
/** Left alone this long, he cheers up. */
export const SULK_MS = 5000;

/** The face he pulls: eyes screwed shut and mouth open, with TONGUE drawn over it. */
export const FUNNY_FACE = frameSetFor('body', 'happy').talkBlink!;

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
  sad: boolean;
}

export const UNTEASED: Teasing = { taps: 0, lastAtMs: -Infinity, sad: false };

/** `face`: he pulls a face. `sad`: this tap made him sad. `sulk`: he was sad already. */
export type TapReaction = 'face' | 'sad' | 'sulk';

/** A tap at `atMs`. Only being left alone for SULK_MS cheers him up again (back to UNTEASED). */
export function tap(was: Teasing, atMs: number): { now: Teasing; reaction: TapReaction } {
  const taps = atMs - was.lastAtMs <= RUN_GAP_MS ? was.taps + 1 : 1;
  const sad = was.sad || taps >= SAD_AT;
  return {
    now: { taps, lastAtMs: atMs, sad },
    reaction: was.sad ? 'sulk' : sad ? 'sad' : 'face',
  };
}
