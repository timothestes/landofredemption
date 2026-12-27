// Which "Negated", "Prevented" and "Interrupted" notes end with a battle. Pure,
// so it is unit tested without the SpacetimeDB runtime.

/** The notes the table draws as a stamp (noteStampWord in app/shared/utils/negatedStamp.ts). */
const STAMP_WORDS = ['negated', 'prevented', 'interrupted'];

export const isStampNote = (note: string): boolean => STAMP_WORDS.includes(note.trim().toLowerCase());

interface NoteAction { id: bigint; actionType: string; payload: string; turnNumber: bigint; phase: string }

/**
 * The cards whose stamp was put on in this turn's battle phase, which is as
 * long as nearly every negate and prevent lasts. A stamp from before the battle
 * stays: Three Woes negates a card for a whole round, from upkeep. Any other
 * note is the players' own and is never touched.
 */
export function stampsToClear(
  cards: readonly { id: bigint; notes: string }[],
  actions: Iterable<NoteAction>,
  turnNumber: bigint,
): bigint[] {
  const stamped = new Map(cards.filter((c) => isStampNote(c.notes)).map((c) => [c.id.toString(), c.id]));
  if (stamped.size === 0) return [];
  const last = new Map<string, NoteAction>();
  for (const action of actions) {
    if (action.actionType !== 'SET_NOTE' && action.actionType !== 'NEGATE') continue;
    let id: unknown;
    try {
      id = JSON.parse(action.payload).cardInstanceId;
    } catch {
      continue;
    }
    if (typeof id !== 'string' || !stamped.has(id)) continue;
    const before = last.get(id);
    if (!before || action.id > before.id) last.set(id, action);
  }
  return [...last]
    .filter(([, action]) => action.turnNumber === turnNumber && action.phase === 'battle')
    .map(([id]) => stamped.get(id)!);
}
