import { afterEach, describe, expect, it, vi } from 'vitest';
import { continueLesson, startLesson } from '../startLesson';
import { clearOtherSavedPlaces, isLessonDone, markLessonDone } from '../lessonProgress';

afterEach(() => {
  vi.unstubAllGlobals();
});

/** A localStorage with what a browser's has, over a Map the test can read. */
function stubLocalStorage(entries: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(entries));
  vi.stubGlobal('localStorage', {
    get length() { return store.size; },
    key: (i: number) => [...store.keys()][i] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  });
  return store;
}

describe('startLesson', () => {
  it('leaves the lesson params under the play client key, then opens that table', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('sessionStorage', { setItem: (k: string, v: string) => store.set(k, v) });
    const visited: string[] = [];

    startLesson((path) => visited.push(path), 'first-battle');

    expect(visited).toHaveLength(1);
    const code = visited[0].replace('/play/', '');
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect([...store.keys()]).toEqual([`stdb_game_params_${code}`]);
    expect(JSON.parse(store.get(`stdb_game_params_${code}`)!)).toEqual({
      role: 'lesson',
      lessonId: 'first-battle',
      deckId: '',
      displayName: '',
      supabaseUserId: '',
    });
  });

  it('starts the lesson it is asked for, not always the first', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('sessionStorage', { setItem: (k: string, v: string) => store.set(k, v) });
    startLesson(() => {}, 'made-up-second');
    expect(JSON.parse([...store.values()][0]).lessonId).toBe('made-up-second');

    store.clear();
    const visited: string[] = [];
    continueLesson((path) => visited.push(path), 'ABC234', 'made-up-second');
    expect(visited).toEqual(['/play/ABC234']);
    expect(JSON.parse(store.get('stdb_game_params_ABC234')!).lessonId).toBe('made-up-second');
  });

  it('writes before it navigates, so the table finds its params', () => {
    const order: string[] = [];
    vi.stubGlobal('sessionStorage', { setItem: () => order.push('write') });
    startLesson(() => order.push('navigate'), 'first-battle');
    expect(order).toEqual(['write', 'navigate']);
  });
});

// The game server keeps one lesson game per browser: starting a lesson
// deletes the games of the others.
describe('the other lessons\' saved places', () => {
  const saved = () => ({
    'learn:first-battle:position': '{"first":1}',
    'learn:first-battle:done': '1',
    'learn:made-up-second:position': '{"second":1}',
    'learn:made-up-second:done': '1',
    'learn:made-up-third:position': '{"third":1}',
    'theme': 'dark',
  });

  it('are forgotten when a lesson starts, before the table opens', () => {
    vi.stubGlobal('sessionStorage', { setItem: () => {} });
    const store = stubLocalStorage(saved());
    let keysAtNavigate: string[] = [];

    startLesson(() => { keysAtNavigate = [...store.keys()]; }, 'made-up-second');

    expect(keysAtNavigate.filter((k) => k.endsWith(':position'))).toEqual(['learn:made-up-second:position']);
  });

  it('are forgotten when a lesson is gone back to', () => {
    vi.stubGlobal('sessionStorage', { setItem: () => {} });
    const store = stubLocalStorage(saved());
    continueLesson(() => {}, 'ABC234', 'first-battle');
    expect([...store.keys()].filter((k) => k.endsWith(':position'))).toEqual(['learn:first-battle:position']);
    expect(store.get('learn:first-battle:position')).toBe('{"first":1}');
  });

  it('go without touching what is done, the lesson\'s own place, or anything else stored', () => {
    const store = stubLocalStorage(saved());
    clearOtherSavedPlaces('made-up-second');
    expect(Object.fromEntries(store)).toEqual({
      'learn:first-battle:done': '1',
      'learn:made-up-second:position': '{"second":1}',
      'learn:made-up-second:done': '1',
      'theme': 'dark',
    });
  });

  it('are not needed for a lesson to start: blocked storage is no error', () => {
    vi.stubGlobal('sessionStorage', { setItem: () => {} });
    vi.stubGlobal('localStorage', {
      get length(): number { throw new Error('blocked'); },
    });
    const visited: string[] = [];
    expect(() => startLesson((path) => visited.push(path), 'first-battle')).not.toThrow();
    expect(visited).toHaveLength(1);
  });
});

describe('lesson progress', () => {
  it('remembers a finished lesson under learn:<id>:done', () => {
    const store = stubLocalStorage();
    expect(isLessonDone('first-battle')).toBe(false);
    markLessonDone('first-battle');
    expect([...store.keys()]).toEqual(['learn:first-battle:done']);
    expect(isLessonDone('first-battle')).toBe(true);
  });

  it('carries on when storage is blocked', () => {
    vi.stubGlobal('localStorage', {
      setItem: () => { throw new Error('blocked'); },
      getItem: () => { throw new Error('blocked'); },
    });
    expect(() => markLessonDone('first-battle')).not.toThrow();
    expect(isLessonDone('first-battle')).toBe(false);
  });
});
