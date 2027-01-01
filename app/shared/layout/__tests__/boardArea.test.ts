import { readdirSync, readFileSync } from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

/**
 * Popups in a game lie over the middle of the board: `overBoard()` in
 * `boardArea.ts`, and nothing else. This reads the source for the ways they
 * used to be centered by hand, each of which came out in a different place.
 */
const ROOT = path.resolve(__dirname, '../../../..');
const DIRS = ['app/play', 'app/shared', 'app/goldfish'];

/** What is centered by hand on purpose, and how often in that file. */
const ALLOWED: Record<string, [count: number, why: string]> = {
  'app/play/[code]/client.tsx': [5, 'whole pages, shown when there is no table: loading, errors'],
  'app/play/spectate/[code]/client.tsx': [2, 'whole pages, shown when there is no table'],
  'app/play/components/BracketRecoveryScreen.tsx': [1, 'a whole page'],
  'app/play/components/RotateDevicePrompt.tsx': [1, 'a whole page'],
  'app/play/components/SpacetimeConnectionResetWrapper.tsx': [1, 'a whole page: the connection is gone'],
  'app/play/lesson/LessonLayer.tsx': [1, 'covers the table while a lesson sets it up'],
  'app/play/components/CardReaderOverlay.tsx': [1, 'one card over the whole screen, on touch'],
  'app/play/components/CardPreviewSystem.tsx': [2, 'one card over the whole screen, and its spinner'],
  'app/play/components/PregameRail.tsx': [1, 'lies on the line between the two Territories'],
  'app/play/components/TurnIndicator.tsx': [2, 'labels over their own button'],
  'app/play/components/ChatPanel.tsx': [2, 'inside the side window, and one card over the whole screen'],
  'app/shared/components/GameToolbar.tsx': [1, 'part of the table, centered in the board'],
  'app/shared/components/DiceOverlay.tsx': [1, 'a label under its die'],
};

const BY_HAND = [
  /left: ?['"]50%['"]/g,
  /\bleft-1\/2\b/g,
  // A cover with a centered child, as a class and as a style.
  /className="[^"]*\binset-0\b[^"]*\bjustify-center\b/g,
  /\binset: ?0,[^{}]*justifyContent: ?['"]center['"]/g,
];

function sources(dir: string): string[] {
  return readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const file = `${dir}/${e.name}`;
    if (e.isDirectory()) return e.name === '__tests__' ? [] : sources(file);
    return file.endsWith('.tsx') ? [file] : [];
  });
}

const files = DIRS.flatMap(sources).map((file) => ({ file, text: readFileSync(path.join(ROOT, file), 'utf8') }));

describe('popups in a game', () => {
  it('are centered with overBoard(), not by hand', () => {
    const wrong = files.flatMap(({ file, text }) => {
      const found = BY_HAND.flatMap((re) => [...text.matchAll(re)]).map((m) => text.slice(0, m.index).split('\n').length);
      const allowed = ALLOWED[file]?.[0] ?? 0;
      return found.length === allowed ? [] : [`${file}: ${found.length} centered by hand, ${allowed} allowed (lines ${found.join(', ')})`];
    });
    expect(wrong, 'Put the popup in an overBoard() wrapper: see app/shared/layout/boardArea.ts').toEqual([]);
  });

  it('never know how wide the side window is', () => {
    const wrong = files.filter(({ file, text }) => file !== 'app/play/components/RightPanel.tsx' && text.includes('20vw')).map((f) => f.file);
    expect(wrong, 'overBoard() follows the side window by itself').toEqual([]);
  });

  it('cover the buttons and the question of a battle', () => {
    const layer = (name: string, before: RegExp) => {
      const { text } = files.find(({ file }) => file === `app/play/components/${name}.tsx`)!;
      return Number(text.match(new RegExp(`${before.source}[^}]*zIndex: (\\d+)`))?.[1]);
    };
    // The phone's side window is the lowest thing that has to cover them (300, app/globals.css).
    expect(layer('BattleResolutionUI', /position: 'absolute', inset: 0/)).toBeLessThan(300);
    expect(layer('AskBar', /left: x, top: y/)).toBeLessThan(300);
  });
});
