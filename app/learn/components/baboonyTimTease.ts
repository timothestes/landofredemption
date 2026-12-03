// The /learn page's easter egg: what taps on BaboonyTim do. Each tap pulls a
// face, tongue out. Keep tapping and he gets angry and bananas rain down on
// him, until he is left alone for a while. No React here so it can be tested
// in node.

import { frameSetFor } from './baboonyTimFrames';

/** Taps this close together are one run. */
export const RUN_GAP_MS = 1500;
/** The tap of a run that makes him angry. */
export const ANGRY_AT = 6;
/** How long he holds a face. */
export const FACE_MS = 900;
/** Left alone this long, he calms down. */
export const CALM_MS = 5000;
/** Bananas that fall when he gets angry, and with each tap after. */
export const BANANAS_WHEN_ANGRY = 6;
export const BANANAS_PER_TAP = 2;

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
  angry: boolean;
}

export const UNTEASED: Teasing = { taps: 0, lastAtMs: -Infinity, angry: false };

/** `face`: he pulls a face. `angry`: this tap made him angry. `again`: he was angry already. */
export type TapReaction = 'face' | 'angry' | 'again';

/** A tap at `atMs`. Only being left alone for CALM_MS calms him down again (back to UNTEASED). */
export function tap(was: Teasing, atMs: number): { now: Teasing; reaction: TapReaction } {
  const taps = atMs - was.lastAtMs <= RUN_GAP_MS ? was.taps + 1 : 1;
  const angry = was.angry || taps >= ANGRY_AT;
  return {
    now: { taps, lastAtMs: atMs, angry },
    reaction: was.angry ? 'again' : angry ? 'angry' : 'face',
  };
}
