// The arrow keys on Tim's bubble: Right presses Next and Left presses Back.
// The decision is here, pure, so it is tested in node; TutorBubble wires it to
// a keydown listener and calls the very handlers its buttons call.

/** The part of a keydown the decision reads. */
export interface ArrowKeyEvent {
  key: string;
  repeat: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

/** What is true of the page at the moment of the key. */
export interface ArrowKeyState {
  /** The Next button is showing (and so enabled: it is drawn only when it can be pressed). */
  canNext: boolean;
  /** The Back button is showing. */
  canBack: boolean;
  /** The Next button reads Restart (a stopped lesson): it starts a new game,
   *  where a reload would resume, so the key leaves it to a click. */
  nextRestarts: boolean;
  /** Focus is in an input, textarea, select or contenteditable element. */
  inField: boolean;
  /** A card menu, a window or modal, or a search window is open over the table. */
  overlayOpen: boolean;
  /** A toast has taken the arrow keys (see toastKeyboardNav). */
  toastActive: boolean;
}

/**
 * Which of Tim's buttons a key presses, or null when it presses neither and
 * the key is to be left alone (the caller does not preventDefault on null).
 */
export function lessonArrowKey(event: ArrowKeyEvent, state: ArrowKeyState): 'next' | 'back' | null {
  if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return null;
  if (event.repeat) return null;
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return null;
  if (state.inField || state.overlayOpen || state.toastActive) return null;
  if (event.key === 'ArrowRight') return state.canNext && !state.nextRestarts ? 'next' : null;
  return state.canBack ? 'back' : null;
}

/**
 * What counts as a window over the table: a card or zone menu, a browse,
 * search, peek or exchange window (each has the draggable title bar), a prompt
 * that blocks the table, the soul chooser, and the "Leave the lesson?" dialog.
 * Tim's own bubble is not one of them, though it too keeps a click from
 * closing a window (data-modal-keep-open).
 */
export const OVERLAY_SELECTOR = [
  '[data-context-menu]',
  '[data-modal-title-bar]',
  '[data-lesson-window]',
  '[data-blocking-prompt]',
  '[data-soul-chooser]',
  '[data-lesson-leave-confirm]',
].join(', ');

/** Whether the element is somewhere a key is typed into. */
export function isFieldTarget(target: { tagName?: string; isContentEditable?: boolean } | null): boolean {
  if (!target) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable === true;
}
