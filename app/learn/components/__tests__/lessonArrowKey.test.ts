import { describe, expect, it } from 'vitest';
import { isFieldTarget, lessonArrowKey, type ArrowKeyEvent, type ArrowKeyState } from '../lessonArrowKey';
import { dispatchToastKey, hasActiveToastNav, registerToastNav, type ToastNavEntry } from '@/app/shared/components/toastKeyboardNav';

const press = (key: string, extra: Partial<ArrowKeyEvent> = {}): ArrowKeyEvent => ({
  key, repeat: false, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...extra,
});
const live = (extra: Partial<ArrowKeyState> = {}): ArrowKeyState => ({
  canNext: true, canBack: true, nextRestarts: false, inField: false, overlayOpen: false, toastActive: false, ...extra,
});

describe('lessonArrowKey', () => {
  it('Right presses Next and Left presses Back', () => {
    expect(lessonArrowKey(press('ArrowRight'), live())).toBe('next');
    expect(lessonArrowKey(press('ArrowLeft'), live())).toBe('back');
  });

  it('does nothing when the button is not showing', () => {
    expect(lessonArrowKey(press('ArrowRight'), live({ canNext: false }))).toBeNull();
    expect(lessonArrowKey(press('ArrowLeft'), live({ canBack: false }))).toBeNull();
  });

  // A stopped lesson's Next reads Restart, and starts a new game where a
  // reload would pick the old one up: that takes a click, not a key.
  it('leaves Restart to a click, and Back still works', () => {
    expect(lessonArrowKey(press('ArrowRight'), live({ nextRestarts: true }))).toBeNull();
    expect(lessonArrowKey(press('ArrowLeft'), live({ nextRestarts: true }))).toBe('back');
  });

  it('one button missing leaves the other working', () => {
    expect(lessonArrowKey(press('ArrowLeft'), live({ canNext: false }))).toBe('back');
    expect(lessonArrowKey(press('ArrowRight'), live({ canBack: false }))).toBe('next');
  });

  it('ignores every other key', () => {
    for (const key of ['ArrowUp', 'ArrowDown', 'Enter', ' ', 'Escape', 'a', 'Tab']) {
      expect(lessonArrowKey(press(key), live())).toBeNull();
    }
  });

  it('ignores auto-repeat', () => {
    expect(lessonArrowKey(press('ArrowRight', { repeat: true }), live())).toBeNull();
    expect(lessonArrowKey(press('ArrowLeft', { repeat: true }), live())).toBeNull();
  });

  it('steps aside for every modifier', () => {
    for (const mod of ['ctrlKey', 'metaKey', 'altKey', 'shiftKey'] as const) {
      expect(lessonArrowKey(press('ArrowRight', { [mod]: true }), live())).toBeNull();
      expect(lessonArrowKey(press('ArrowLeft', { [mod]: true }), live())).toBeNull();
    }
  });

  it('steps aside while focus is in a field', () => {
    expect(lessonArrowKey(press('ArrowRight'), live({ inField: true }))).toBeNull();
    expect(lessonArrowKey(press('ArrowLeft'), live({ inField: true }))).toBeNull();
  });

  it('steps aside while a menu, window or search window is open', () => {
    expect(lessonArrowKey(press('ArrowRight'), live({ overlayOpen: true }))).toBeNull();
    expect(lessonArrowKey(press('ArrowLeft'), live({ overlayOpen: true }))).toBeNull();
  });

  it('leaves the arrows to an active toast', () => {
    expect(lessonArrowKey(press('ArrowRight'), live({ toastActive: true }))).toBeNull();
    expect(lessonArrowKey(press('ArrowLeft'), live({ toastActive: true }))).toBeNull();
  });
});

describe('isFieldTarget', () => {
  it('knows the places a key is typed into', () => {
    expect(isFieldTarget({ tagName: 'INPUT' })).toBe(true);
    expect(isFieldTarget({ tagName: 'TEXTAREA' })).toBe(true);
    expect(isFieldTarget({ tagName: 'SELECT' })).toBe(true);
    expect(isFieldTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true);
  });
  it('is false for anything else', () => {
    expect(isFieldTarget({ tagName: 'BUTTON' })).toBe(false);
    expect(isFieldTarget({ tagName: 'BODY', isContentEditable: false })).toBe(false);
    expect(isFieldTarget(null)).toBe(false);
  });
});

describe('with the toast keyboard nav', () => {
  const entry = (): ToastNavEntry => ({ priority: 0, onLeft: () => {}, onRight: () => {}, onEnter: () => {}, onEscape: () => {} });

  it('says whether a toast is registered', () => {
    expect(hasActiveToastNav()).toBe(false);
    const off = registerToastNav(entry());
    expect(hasActiveToastNav()).toBe(true);
    off();
    expect(hasActiveToastNav()).toBe(false);
  });

  it('the toast keeps the arrows and the lesson does not take them', () => {
    let toastRight = 0;
    const off = registerToastNav({ ...entry(), onRight: () => { toastRight += 1; } });
    expect(dispatchToastKey('ArrowRight', false)).toBe(true);
    expect(toastRight).toBe(1);
    expect(lessonArrowKey(press('ArrowRight'), live({ toastActive: hasActiveToastNav() }))).toBeNull();
    off();
    expect(lessonArrowKey(press('ArrowRight'), live({ toastActive: hasActiveToastNav() }))).toBe('next');
  });
});
