import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import LessonComplete from '../components/LessonComplete';
import { lessonAfter, lessonRows, plannedAfter, readyForFullGame, toLessonList, toPlannedList, type LessonInfo } from '../lessonList';
import { COURSE, LESSONS, LESSON_LIST, PLANNED_LIST } from '../lessons/registry';

// The registered lessons with a made-up one after them, so the list is tested
// with two lessons whether or not a second one has been written yet.
const first = LESSON_LIST[0];
const madeUp = { lesson: { id: 'made-up-second' }, title: 'A second game', teaches: 'Something new', minutes: 12, level: 'beginner' as const };
const two = toLessonList([LESSONS[0], madeUp]);
const three = toLessonList([LESSONS[0], madeUp, { ...madeUp, lesson: { id: 'made-up-third' } }]);

const rows = (list: LessonInfo[], done: string[], places: Record<string, string> = {}) =>
  lessonRows(list, (id) => done.includes(id), (id) => places[id] ?? null);
const statuses = (list: LessonInfo[], done: string[]) => rows(list, done).map((r) => r.status);

describe('the lesson list', () => {
  it('starts with first-battle, numbered from 1 in the order registered', () => {
    expect(first).toMatchObject({ id: 'first-battle', number: 1 });
    expect(LESSON_LIST.map((l) => l.number)).toEqual(LESSON_LIST.map((_, i) => i + 1));
    expect(two.map((l) => [l.number, l.id])).toEqual([[1, 'first-battle'], [2, 'made-up-second']]);
    expect(two[1]).toEqual({ id: 'made-up-second', number: 2, title: 'A second game', teaches: 'Something new', minutes: 12, level: 'beginner' });
  });

  it('numbers a written lesson by its place in the whole course, lessons not written yet included', () => {
    const planned = { title: 'Not yet', teaches: 'Later', level: 'intermediate' as const };
    const course = [LESSONS[0], planned, madeUp];
    expect(toLessonList(course).map((l) => [l.number, l.id])).toEqual([[1, 'first-battle'], [3, 'made-up-second']]);
    expect(toPlannedList(course)).toEqual([{ number: 2, title: 'Not yet', teaches: 'Later', level: 'intermediate' }]);
    // The end screen's "Next lesson" skips a place that cannot be played yet.
    expect(lessonAfter(toLessonList(course), 'first-battle')?.id).toBe('made-up-second');
  });

  // The outline the site owner set on 2026-11-28 (roadmap in
  // docs/superpowers/specs/2026-11-28-learn-roadmap.md).
  it('lists the whole course: every place written or planned, beginner first, Building a deck last', () => {
    expect(COURSE).toHaveLength(14);
    const numbers = [...LESSON_LIST.map((l) => l.number), ...PLANNED_LIST.map((l) => l.number)].sort((a, b) => a - b);
    expect(numbers).toEqual(COURSE.map((_, i) => i + 1));
    const order = { beginner: 0, intermediate: 1, advanced: 2 };
    const levels = COURSE.map((e) => order[e.level]);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    expect(COURSE[COURSE.length - 1].title).toBe('Building a deck');
    for (const l of PLANNED_LIST) {
      expect(l.title.trim(), String(l.number)).not.toBe('');
      expect(l.teaches, String(l.number)).not.toMatch(/\.$/);
    }
  });

  it('gives every registered lesson a title, what it teaches and a length', () => {
    for (const l of LESSON_LIST) {
      expect(l.title.trim(), l.id).not.toBe('');
      expect(l.teaches.trim(), l.id).not.toBe('');
      // The row adds its own full stop.
      expect(l.teaches, l.id).not.toMatch(/\.$/);
      expect(l.minutes, l.id).toBeGreaterThan(0);
    }
  });
});

describe('which lesson is next', () => {
  it('is the first lesson for a new visitor, and the rest come later', () => {
    expect(statuses(two, [])).toEqual(['next', 'later']);
    expect(statuses(three, [])).toEqual(['next', 'later', 'later']);
  });

  it('moves on as lessons are finished', () => {
    expect(statuses(two, ['first-battle'])).toEqual(['done', 'next']);
    expect(statuses(three, ['first-battle', 'made-up-second'])).toEqual(['done', 'done', 'next']);
  });

  it('is the first unfinished lesson even when a later one was done first', () => {
    expect(statuses(two, ['made-up-second'])).toEqual(['next', 'done']);
    expect(statuses(three, ['made-up-second'])).toEqual(['next', 'done', 'later']);
  });

  it('is nothing once every lesson is done', () => {
    expect(statuses(two, ['first-battle', 'made-up-second'])).toEqual(['done', 'done']);
  });

  it('says which lesson a later one is best taken after: the nearest unfinished one before it', () => {
    expect(rows(two, []).map((r) => r.bestAfter)).toEqual([null, 1]);
    expect(rows(three, []).map((r) => r.bestAfter)).toEqual([null, 1, 2]);
    expect(rows(three, ['made-up-second']).map((r) => r.bestAfter)).toEqual([null, null, 1]);
    expect(rows(two, ['first-battle']).map((r) => r.bestAfter)).toEqual([null, null]);
  });

  it('carries a saved place on its own lesson, whatever that lesson\'s state', () => {
    expect(rows(two, [], { 'first-battle': 'ABC234' }).map((r) => r.continueCode)).toEqual(['ABC234', null]);
    const replaying = rows(two, ['first-battle'], { 'first-battle': 'ABC234' });
    expect(replaying.map((r) => [r.status, r.continueCode])).toEqual([['done', 'ABC234'], ['next', null]]);
  });
});

describe('the lesson after this one', () => {
  it('is the next on the list, and nothing after the last', () => {
    expect(lessonAfter(two, 'first-battle')?.id).toBe('made-up-second');
    expect(lessonAfter(two, 'made-up-second')).toBeNull();
    expect(lessonAfter(three, 'made-up-second')?.id).toBe('made-up-third');
    expect(lessonAfter(two, 'no-such-lesson')).toBeNull();
    expect(lessonAfter([first], 'first-battle')).toBeNull();
  });

  // The end screen as the play page draws it: LessonLayer hands it lessonAfter().
  const endScreen = (list: LessonInfo[], lessonId: string) => {
    const nextLesson = lessonAfter(list, lessonId);
    return renderToStaticMarkup(
      createElement(LessonComplete, {
        lessonId,
        learned: ['One thing.'],
        onPlayAgain: () => {},
        nextLesson,
        onNextLesson: nextLesson ? () => {} : undefined,
        offerFullGame: readyForFullGame(list, lessonId),
      }),
    );
  };

  it('is offered on the end screen only when there is one', () => {
    const withNext = endScreen(two, 'first-battle');
    expect(withNext).toContain('data-lesson-next-lesson="made-up-second"');
    expect(withNext).toContain('Next lesson: A second game');

    // After the last lesson the one filled button is Go home, back to /learn
    // (Tim, 12/03: "It should be the biggest button, not practice with a
    // starter deck"). The game against the computer is beside it.
    const last = endScreen(two, 'made-up-second');
    expect(last).not.toContain('data-lesson-next-lesson');
    expect(last).not.toContain('Next lesson');
    expect(last).toMatch(/<a [^>]*href="\/learn"[^>]*>Go home/);
    expect(last).toContain('data-lesson-go-home');
    expect(last).toContain('data-lesson-primary="go-home"');
    expect(last).toMatch(/<a [^>]*href="\/play\/ai\?level=easy"[^>]*>Play the computer<\/a>/);
    // With a next lesson, that stays the big button and Go home is beside it.
    expect(withNext).toContain('data-lesson-primary="next-lesson"');
    expect(withNext).toContain('data-lesson-go-home');
    expect(withNext).toContain('Play the computer with a starter deck');
  });

  it('has the game against the computer as a button beside it, once that is offered', () => {
    const html = renderToStaticMarkup(
      createElement(LessonComplete, { lessonId: 'first-battle', learned: [], onPlayAgain: () => {}, nextLesson: two[1], onNextLesson: () => {}, offerFullGame: true }),
    );
    expect(html).toContain('data-lesson-primary="next-lesson"');
    expect(html).toMatch(/>Play the computer<\/a>/);
    expect(html).not.toContain('Play the computer with a starter deck</a>');
    // Go home makes room for it, and is the quiet link.
    expect(html.match(/data-lesson-go-home/g)).toHaveLength(1);
    expect(html.indexOf('data-lesson-go-home')).toBeGreaterThan(html.indexOf('Play again'));
  });

  // The end screen is kept short (the site owner, 2026-11-27): one way on,
  // "Play again", and one quiet link. He cut "Practice alone" and "Create an
  // account" (2026-11-28), and the rules link goes to the short guide, not
  // the full rulebook.
  it('leaves Play again and the short rules guide on the end screen either way', () => {
    for (const html of [endScreen(two, 'first-battle'), endScreen(two, 'made-up-second')]) {
      for (const step of ['Read the rules', 'Quick-Start-Guide.pdf', 'Play again']) {
        expect(html, step).toContain(step);
      }
      for (const cut of ['Practice alone', 'Create an account', 'REG_PDF']) {
        expect(html, cut).not.toContain(cut);
      }
    }
  });
});

describe('when the game against the computer is offered with a button', () => {
  it('is from the last beginner lesson on', () => {
    const lastBeginner = LESSON_LIST.findLastIndex((l) => l.level === 'beginner');
    const ready = LESSON_LIST.filter((l) => readyForFullGame(LESSON_LIST, l.id)).map((l) => l.id);
    expect(ready).toEqual(LESSON_LIST.slice(lastBeginner).map((l) => l.id));
    expect(readyForFullGame(LESSON_LIST, 'no-such-lesson')).toBe(false);
  });
});

// When the next place in the course is not written yet, the end screen says it
// is coming soon (the site owner, 2026-11-28: people should know new lessons
// are not out yet but are coming).
describe('a lesson not written yet', () => {
  const planned = { title: 'Not yet', teaches: 'Later', level: 'beginner' as const };
  const course = [LESSONS[0], planned, madeUp];
  const list = toLessonList(course);
  const plannedList = toPlannedList(course);

  it('is the one straight after this lesson, and nothing otherwise', () => {
    expect(plannedAfter(list, plannedList, 'first-battle')).toEqual({ number: 2, title: 'Not yet', teaches: 'Later', level: 'beginner' });
    expect(plannedAfter(list, plannedList, 'made-up-second')).toBeNull();
    expect(plannedAfter(two, [], 'first-battle')).toBeNull();
    expect(plannedAfter(list, plannedList, 'no-such-lesson')).toBeNull();
  });

  it('is said on the end screen to be coming soon and not out yet', () => {
    const html = renderToStaticMarkup(
      createElement(LessonComplete, {
        lessonId: 'first-battle',
        learned: ['One thing.'],
        onPlayAgain: () => {},
        comingSoon: plannedAfter(list, plannedList, 'first-battle'),
      }),
    );
    expect(html).toContain('data-lesson-coming-soon="2"');
    expect(html).toContain('Coming soon: </span>Lesson 2, Not yet.');
    expect(html).toContain('out yet');
    expect(html).toContain('Play the computer with a starter deck');
  });

  it('is not mentioned when there is nothing coming', () => {
    const html = renderToStaticMarkup(
      createElement(LessonComplete, { lessonId: 'first-battle', learned: ['One thing.'], onPlayAgain: () => {} }),
    );
    expect(html).not.toContain('Coming soon');
  });
});
