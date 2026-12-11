// The words of a lesson, apart from what it does: every line BaboonyTim says
// (his own line on each step, the "not that one" refusals, the refusal for a
// card, the phase refusal, the line when the lesson stops) and the end
// screen's words. The site owner rewords them on /admin/lessons; the rewording
// is kept in the `lesson_line_edits` table and laid over the script when a
// lesson is played (app/play/lesson/LessonLayer.tsx).
//
// An edit is keyed by the line's words as the script has them, not by the
// step: it changes every place the lesson says those words, so lines meant to
// be the same stay the same (the runner and the look-back list compare lines
// by their words). When a script's line is reworded in code, an edit of the
// old words matches nothing and is dropped: the code wins.
//
// Design: docs/superpowers/specs/2026-12-10-learn-lesson-line-editor-design.md.
// Plain data in and out: no React, no Supabase.

import { LINE_ICONS, type Bubble, type Lesson, type Step } from './types';

/** Rewordings, from a line's words in the script to the words to say instead. */
export type LineEdits = ReadonlyMap<string, string>;

/**
 * A copy of the lesson with `fn` applied to every line, and nothing else
 * changed. The one walker over a lesson's lines: what the editor lists and
 * what the player rewords are the same lines.
 */
export function mapLessonText(lesson: Lesson, fn: (text: string) => string): Lesson {
  const bubble = (b: Bubble): Bubble => ({ ...b, text: fn(b.text) });
  const step = (s: Step): Step => {
    switch (s.kind) {
      case 'say':
        return { ...s, bubbles: s.bubbles.map(bubble) };
      case 'do':
        return {
          ...s,
          bubble: bubble(s.bubble),
          notThatOne: s.notThatOne.map(fn),
          ...(s.notThisCard ? { notThisCard: s.notThisCard.map((n) => ({ ...n, line: fn(n.line) })) } : {}),
          ...(s.phaseRefusal !== undefined ? { phaseRefusal: fn(s.phaseRefusal) } : {}),
        };
      case 'opponent':
        return s.bubble ? { ...s, bubble: bubble(s.bubble) } : s;
      case 'complete':
        return {
          ...s,
          bubble: bubble(s.bubble),
          learned: s.learned.map(fn),
          ...(s.note !== undefined ? { note: fn(s.note) } : {}),
        };
      case 'branch':
      case 'rewind':
        return s;
    }
  };
  const refusals = lesson.phaseRefusals;
  return {
    ...lesson,
    steps: lesson.steps.map(step),
    stopped: bubble(lesson.stopped),
    ...(refusals ? { phaseRefusals: { back: fn(refusals.back), skip: fn(refusals.skip), notNow: fn(refusals.notNow) } } : {}),
  };
}

/** The lesson as it is played with these edits. The very lesson when there are none. */
export function withLineEdits(lesson: Lesson, edits: LineEdits): Lesson {
  if (edits.size === 0) return lesson;
  return mapLessonText(lesson, (text) => edits.get(text) ?? text);
}

/** Every line of the lesson, with how many places say it. */
export function lessonLineCounts(lesson: Lesson): Map<string, number> {
  const counts = new Map<string, number>();
  mapLessonText(lesson, (text) => {
    counts.set(text, (counts.get(text) ?? 0) + 1);
    return text;
  });
  return counts;
}

// ---------------------------------------------------------------------------
// The editor's form of a line
// ---------------------------------------------------------------------------

type IconName = keyof typeof LINE_ICONS;
const ICON_NAMES = Object.keys(LINE_ICONS) as IconName[];

/** A line as the editor shows it: each inline icon as its name in braces, `{hero}`. */
export function toEditableText(text: string): string {
  return ICON_NAMES.reduce((t, name) => t.split(LINE_ICONS[name].char).join(`{${name}}`), text);
}

/** The editor's form back to the stored one. */
export function fromEditableText(text: string): string {
  return ICON_NAMES.reduce((t, name) => t.split(`{${name}}`).join(LINE_ICONS[name].char), text);
}

/**
 * What a typed line is saved as: icons as their characters, on one row (a
 * bubble has no line breaks, and a pasted one would only show as a space),
 * trimmed. The editor and the save action both use it.
 */
export function storedLine(typed: string): string {
  return fromEditableText(typed).replace(/\s*[\r\n]+\s*/g, ' ').trim();
}

/** An icon's name a misspelt `{name}` was probably meant to be, or null. */
function iconLike(placeholder: string): IconName | null {
  const plain = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '');
  const typed = plain(placeholder);
  let best: { name: IconName; d: number } | null = null;
  for (const name of ICON_NAMES) {
    const d = editDistance(typed, plain(name));
    if (d <= 2 && (!best || d < best.d)) best = { name, d };
  }
  return best?.name ?? null;
}

function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

// ---------------------------------------------------------------------------
// What a saved line must be
// ---------------------------------------------------------------------------

/** No line is longer than this, whatever it is. */
export const LINE_MAX = 400;
/** About what fits one speech bubble on a phone. Longer lines are allowed, with a warning. */
export const BUBBLE_COMFORT = 125;

/** The house rule: protect and withdraw, never immune or ignore (a lesson test enforces it in code). */
const BANNED = /\bimmune\b|\bignor(e|es|ed|ing)\b/i;
/** A placeholder the runner fills in, such as `{next}` in a phase refusal. Icons are characters by now. */
const PLACEHOLDER = /\{[^{}]*\}/g;

export interface LineCheck {
  /** Why the line can't be saved, or null. */
  error: string | null;
  /** Things worth knowing that don't stop a save. */
  warnings: string[];
}

/** Whether `text` (stored form) may replace the script's `original`. */
export function checkLine(original: string, text: string): LineCheck {
  const trimmed = text.trim();
  if (trimmed === '') return { error: "A line can't be empty.", warnings: [] };
  if (trimmed.length > LINE_MAX) return { error: `A line can't be longer than ${LINE_MAX} characters.`, warnings: [] };
  if (BANNED.test(trimmed)) {
    return { error: 'BaboonyTim never says "immune" or "ignore". Say protected or withdraw instead.', warnings: [] };
  }
  const had = placeholderCounts(original);
  const has = placeholderCounts(trimmed);
  for (const [p, n] of has) {
    const allowed = had.get(p) ?? 0;
    if (allowed === 0) {
      const meant = iconLike(p);
      return {
        error: meant ? `${p} isn't an icon's name. Did you mean {${meant}}?` : `${p} isn't an icon, or a word this line fills in. Take it out.`,
        warnings: [],
      };
    }
    // The runner fills in only the first one (lessonRunner's phase refusal).
    if (n > allowed) return { error: `${p} can only be used ${allowed === 1 ? 'once' : `${allowed} times`} in this line.`, warnings: [] };
  }

  const warnings: string[] = [];
  if (trimmed.length > BUBBLE_COMFORT) {
    warnings.push(`Lines over ${BUBBLE_COMFORT} characters may not fit in the speech bubble on a phone.`);
  }
  for (const p of had.keys()) {
    if (!has.has(p)) warnings.push(`${p} is gone. It's where the lesson puts the next phase's name.`);
  }
  return { error: null, warnings };
}

function placeholderCounts(text: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const p of text.match(PLACEHOLDER) ?? []) counts.set(p, (counts.get(p) ?? 0) + 1);
  return counts;
}
