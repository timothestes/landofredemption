import { afterEach, describe, expect, it, vi } from 'vitest';
import { startLesson } from '../startLesson';
import { isLessonDone, markLessonDone } from '../lessonProgress';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('startLesson', () => {
  it('leaves the lesson params under the play client key, then opens that table', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('sessionStorage', { setItem: (k: string, v: string) => store.set(k, v) });
    const visited: string[] = [];

    startLesson((path) => visited.push(path));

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

  it('writes before it navigates, so the table finds its params', () => {
    const order: string[] = [];
    vi.stubGlobal('sessionStorage', { setItem: () => order.push('write') });
    startLesson(() => order.push('navigate'));
    expect(order).toEqual(['write', 'navigate']);
  });
});

describe('lesson progress', () => {
  it('remembers a finished lesson under learn:<id>:done', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      setItem: (k: string, v: string) => store.set(k, v),
      getItem: (k: string) => store.get(k) ?? null,
    });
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
