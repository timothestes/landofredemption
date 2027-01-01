import type { CSSProperties } from 'react';

/**
 * Where popups go in a game: over the middle of the board, which is everything
 * left of the side window and under the turn bar. The hands, the toolbar and the
 * table's art share that middle. It follows the side window as it slides.
 *
 * Every popup lies in an `overBoard()` wrapper. Never write a side window width,
 * `left: '50%'` or a window-wide `inset: 0` for one: `boardArea.test.ts` fails.
 * The survey behind the rule: `prompt_context/play_popups.md`.
 */

/** The canvas reports the board's edges, so nothing else has to know what stands beside it. */
export function publishBoardArea(board: Element) {
  const { left, right, top } = board.getBoundingClientRect();
  const root = document.documentElement;
  root.style.setProperty('--board-left', `${left}px`);
  root.style.setProperty('--board-right', `${root.clientWidth - right}px`);
  root.style.setProperty('--board-top', `${top}px`);
}

export function clearBoardArea() {
  for (const edge of ['left', 'right', 'top']) document.documentElement.style.removeProperty(`--board-${edge}`);
}

/**
 * The top margin of a notice `px` down the board, or under the bar with the
 * stars (StarActivation) while that is up, since a notice would cover its buttons.
 */
export const noticeTop = (px: number, below = 0) =>
  `calc(max(${px}px, var(--star-bar-bottom, 0px) - var(--board-top, 0px) + 12px) + ${below}px)`;

/**
 * The wrapper of a popup, or its scrim. Clicks pass through it: give the popup
 * `pointerEvents: 'auto'`, or the wrapper itself when it is a scrim. Set `top`
 * and `bottom` popups off the edge with a margin on the popup.
 *
 * Without a board on the page it is the whole window. On a phone it is the whole
 * screen too, as the side window covers the board there (`globals.css`).
 */
export function overBoard(at: 'center' | 'top' | 'bottom' = 'center'): CSSProperties {
  return {
    position: 'fixed',
    top: 0,
    bottom: 0,
    left: 'var(--board-left, 0px)',
    right: 'var(--board-right, 0px)',
    paddingTop: 'var(--board-top, 0px)',
    display: 'flex',
    justifyContent: 'center',
    alignItems: at === 'top' ? 'flex-start' : at === 'bottom' ? 'flex-end' : 'center',
    pointerEvents: 'none',
  };
}
