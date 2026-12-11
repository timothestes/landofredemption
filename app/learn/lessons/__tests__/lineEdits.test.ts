import { describe, expect, it } from 'vitest';
import { lessonScriptVersion } from '../../runner/lessonResume';
import { checkLine, fromEditableText, lessonLineCounts, storedLine, toEditableText, withLineEdits } from '../lineEdits';
import { LESSONS } from '../registry';
import { LINE_ICONS, type Lesson } from '../types';

const wrap = (text: string) => `«${text}»`;
const wrapped = (text: string) => text.startsWith('«') && text.endsWith('»');

/** Every line of the lesson edited: each one the walker found, wrapped in «». */
function wrapAll(lesson: Lesson): Lesson {
  return withLineEdits(lesson, new Map([...lessonLineCounts(lesson).keys()].map((t) => [t, wrap(t)])));
}

/**
 * Every string in the lesson that BaboonyTim says or the end screen shows,
 * found without the walker: a bubble is any object with a `mood`, and the
 * rest are the lists and fields named in types.ts.
 */
function spokenStrings(value: unknown, key = ''): string[] {
  if (typeof value === 'string') return [];
  if (Array.isArray(value)) {
    if (key === 'notThatOne' || key === 'learned') return value as string[];
    return value.flatMap((v) => spokenStrings(v, key));
  }
  if (!value || typeof value !== 'object') return [];
  const obj = value as Record<string, unknown>;
  const own: string[] = [];
  if ('mood' in obj && typeof obj.text === 'string') own.push(obj.text);
  if (key === 'notThisCard' && typeof obj.line === 'string') own.push(obj.line);
  for (const field of ['phaseRefusal', 'note'] as const) {
    // A complete step's `note`. An expectation's `note` is a type, not a line.
    if (typeof obj[field] === 'string' && obj.type === undefined) own.push(obj[field] as string);
  }
  if (key === 'phaseRefusals') own.push(...Object.values(obj).filter((v): v is string => typeof v === 'string'));
  return [...own, ...Object.entries(obj).flatMap(([k, v]) => spokenStrings(v, k))];
}

describe('the lines of a lesson', () => {
  for (const { lesson } of LESSONS) {
    it(`${lesson.id}: the walker finds every line, and only lines`, () => {
      const edited = wrapAll(lesson);
      const spoken = spokenStrings(edited);
      expect(spoken.length).toBeGreaterThan(20);
      for (const text of spoken) expect(wrapped(text), text).toBe(true);
      // And nothing else was touched: the walker wrapped exactly those strings.
      expect(JSON.stringify(edited).split('«').length - 1).toBe(spoken.length);
      // Card notes ("Negated", "Prevented") are table state, not lines: untouched.
      const notes = (l: Lesson) => JSON.stringify(l.steps).match(/"type":"(setNote|note)"[^}]*"text":"[^"]*"/g) ?? [];
      expect(notes(edited)).toEqual(notes(lesson));
    });
  }

  it('counts a line said in several places once per place', () => {
    const lesson = LESSONS.find((e) => e.lesson.id === 'fortresses')!.lesson;
    // Lesson 7's refusal for a Hero offered as a blocker, said at every block.
    expect(lessonLineCounts(lesson).get('Heroes attack. Evil Characters block.')).toBeGreaterThan(1);
  });
});

describe('withLineEdits', () => {
  const lesson = LESSONS[0].lesson;
  const [first] = lessonLineCounts(lesson).keys();

  it('gives back the very lesson when there is nothing to change', () => {
    expect(withLineEdits(lesson, new Map())).toBe(lesson);
  });

  it('changes the line everywhere it is said, and leaves the code lesson alone', () => {
    const before = JSON.stringify(lesson);
    const version = lessonScriptVersion(lesson);
    const edited = withLineEdits(lesson, new Map([[first, 'Hello there.']]));
    expect(JSON.stringify(edited)).toContain('Hello there.');
    expect(lessonLineCounts(edited).get('Hello there.')).toBe(lessonLineCounts(lesson).get(first));
    expect(lessonLineCounts(edited).has(first)).toBe(false);
    expect(JSON.stringify(lesson)).toBe(before);
    expect(lessonScriptVersion(lesson)).toBe(version);
  });

  it('keeps everything but the words', () => {
    const edited = wrapAll(lesson);
    const unwrap = (l: Lesson) => JSON.stringify(l).replace(/«|»/g, '');
    expect(unwrap(edited)).toBe(JSON.stringify(lesson));
  });
});

describe('icons in the editor', () => {
  it('shows each icon as a word in braces, and turns it back', () => {
    const stored = `Heroes have a ${LINE_ICONS.hero.char} and Evil Characters a ${LINE_ICONS.evilCharacter.char}.`;
    const editable = toEditableText(stored);
    expect(editable).toBe('Heroes have a {hero} and Evil Characters a {evilCharacter}.');
    expect(fromEditableText(editable)).toBe(stored);
  });

  it('saves a typed line on one row, trimmed, with its icons', () => {
    expect(storedLine('  A {hero}\nattacks.\r\n  Go on. ')).toBe(`A ${LINE_ICONS.hero.char} attacks. Go on.`);
  });
});

describe('checkLine', () => {
  it('refuses an empty line', () => {
    expect(checkLine('Go on.', '   ').error).toMatch(/empty/);
  });

  it('refuses immune and ignore', () => {
    expect(checkLine('Go on.', 'He is immune to that.').error).toMatch(/immune/);
    expect(checkLine('Go on.', 'It ignores protection.').error).toMatch(/immune/);
  });

  it('refuses a placeholder the original never had', () => {
    expect(checkLine('Go on.', 'Next is {next}.').error).toMatch(/\{next\}/);
    expect(checkLine('One phase at a time. Next is {next}.', 'Slow down: {next} comes next.').error).toBeNull();
  });

  it('refuses a placeholder used more often than the original uses it (only the first is filled in)', () => {
    expect(checkLine('One phase at a time. Next is {next}.', '{next}! Go on to {next}.').error).toMatch(/once/);
  });

  it('names the icon a misspelt one was meant to be', () => {
    expect(checkLine('Go on.', storedLine('A {goodenhancement} helps.')).error).toMatch(/Did you mean \{goodEnhancement\}\?/);
    expect(checkLine('Go on.', storedLine('A {heroo} attacks.')).error).toMatch(/Did you mean \{hero\}\?/);
    expect(checkLine('Go on.', storedLine('A {banana} attacks.')).error).toMatch(/isn't an icon, or a word this line fills in/);
  });

  it('allows an icon anywhere', () => {
    expect(checkLine('Go on.', `A ${LINE_ICONS.hero.char} attacks.`).error).toBeNull();
  });

  it('refuses a line too long to be a line', () => {
    expect(checkLine('Go on.', 'a'.repeat(401)).error).toMatch(/400/);
  });

  it('warns about a long line and a dropped {next}, without refusing', () => {
    const long = checkLine('Go on.', 'a '.repeat(70));
    expect(long.error).toBeNull();
    expect(long.warnings.join(' ')).toMatch(/125/);
    const dropped = checkLine('One phase at a time. Next is {next}.', 'One phase at a time.');
    expect(dropped.error).toBeNull();
    expect(dropped.warnings.join(' ')).toMatch(/\{next\}/);
  });
});
