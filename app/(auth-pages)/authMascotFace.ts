// What BaboonyTim does on the sign-in, sign-up and reset-password pages: which
// face he has for what the visitor is doing in the form, and where he looks as
// they type. No React and no DOM here, so it is tested in node.

import type { TimCover } from '@/app/learn/components/baboonyTimCover';
import type { TimMood } from '@/app/learn/components/baboonyTimFrames';
import { TRAVEL } from '@/app/learn/components/baboonyTimGaze';

/** What the visitor is doing in the form. */
export interface Watched {
  /** The field being typed in. */
  field: 'email' | 'password' | null;
  /** The password is on show as plain text. */
  shown: boolean;
  /** The email typed so far has an @ in it. */
  hasAt: boolean;
  /**
   * How far to the side of him the caret is, -1 (well to his left on screen)
   * to 1, for a field he reads as it is typed. Null when he is reading nothing.
   */
  across: number | null;
  /** A field has been typed in, or at least entered, since the page loaded. */
  touched: boolean;
}

export const UNWATCHED: Watched = { field: null, shown: false, hasAt: false, across: null, touched: false };

/** How far his head leans towards a caret at the end of a field, in degrees. */
export const MAX_LEAN = 4;

/**
 * His face for what the visitor is doing. `idle` is the face the page starts
 * him with (sad after a refused sign-in, say): he drops it for his happy one
 * as soon as a field is entered, since only that face has eyes that turn.
 */
export function faceFor(idle: TimMood, watched: Watched): { mood: TimMood; mouthOpen: boolean; cover: TimCover | null } {
  return {
    mood: watched.touched ? 'happy' : idle,
    // His mouth opens once the address has its @, the way he would say "aha".
    mouthOpen: watched.field === 'email' && watched.hasAt,
    // He does not look at a password: hands over his eyes, unless it is on show anyway.
    cover: watched.field === 'password' ? (watched.shown ? 'peek' : 'eyes') : null,
  };
}

/**
 * Where the caret is across the page, for a field at `left` of `width`, whose
 * text starts `inset` in from its edge and runs `textWidth` to the caret. Text
 * too long for the field scrolls, and the caret stays at the field's far end.
 */
export function caretX(field: { left: number; width: number }, inset: number, textWidth: number): number {
  return field.left + Math.min(inset + textWidth, field.width - inset);
}

/**
 * How far to the side of him a caret is, -1 to 1 (Watched.across): half the
 * field's width away from his middle is as far as he turns.
 */
export function lookAcross(caret: number, timMiddle: number, fieldWidth: number): number {
  if (fieldWidth <= 0) return 0;
  return Math.max(-1, Math.min(1, (caret - timMiddle) / (fieldWidth / 2)));
}

/**
 * Where his pupils go to read a field (BaboonyTim's `gaze`). The fields are
 * below him, so he looks all the way down, and across as far as the caret is.
 */
export function fieldGaze(across: number): { x: number; y: number } {
  return { x: across * TRAVEL.x, y: TRAVEL.y };
}
