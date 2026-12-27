// Which logged actions a negate can put back.
//
// A negate undoes what a card did in the current phase and nothing earlier
// (REG 11.1, Instant Effects: "can only be undone in the phase they
// completed"). The log does not say which card caused a move, so the player
// picks from this list. The client shows it and the server checks against it,
// so the two cannot disagree. Pure: no spacetimedb import.

export interface LoggedAction {
  id: bigint;
  actionType: string;
  payload: string;
}

/** Actions a card's ability can cause. Phases, looks and the rescue that wins a
 *  battle (SURRENDER_SOUL) are left out. */
const PUT_BACK = new Set([
  'DRAW', 'DRAW_MULTIPLE', 'DRAW_BOTTOM_OF_DECK', 'MATTHEW_DRAW_BRIGADES', 'DRAW_AND_TOPDECK_SELF',
  'MOVE_CARD', 'MOVE_CARDS_BATCH', 'MOVE_OPPONENT_CARD', 'MOVE_TO_TOP_OF_DECK', 'MOVE_TO_BOTTOM_OF_DECK',
  'ENTER_BATTLE', 'EXCHANGE', 'EXCHANGE_HAND_WITH_RESERVE', 'SHUFFLE_INTO_DECK', 'SHUFFLE_AND_DRAW',
  'DISCARD_TOP_OF_DECK', 'DISCARD_BOTTOM_OF_DECK', 'RESERVE_TOP_OF_DECK', 'UNDERDECK_TOP_OF_DECK',
  'DISCARD_SELF_AND_DRAW', 'DISCARD_SELF_SHUFFLE_RESERVE', 'DISCARD_CHARACTERS_FROM_RESERVE',
  'RANDOM_HAND_TO_ZONE', 'RANDOM_OPPONENT_HAND_TO_ZONE', 'RANDOM_RESERVE_TO_ZONE',
  'RESURRECT_HEROES', 'BAND_HEROES_FROM_DECK', 'PLAY_ALL_LOST_SOULS', 'THREE_NAILS_RESET',
  'SPAWN_TOKEN', 'SPAWN_LOST_SOUL', 'REMOVE_TOKEN', 'MEEK', 'UNMEEK', 'ADD_COUNTER', 'REMOVE_COUNTER',
  'RESCUE_LOST_SOUL', 'SURRENDER_LOST_SOUL',
]);

const IN_PLAY = new Set(['territory', 'land-of-bondage', 'battle']);

function read(payload: string): Record<string, any> {
  try {
    const parsed = JSON.parse(payload);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

const idsIn = (payload: string): string[] => {
  const { actionIds } = read(payload);
  return Array.isArray(actionIds) ? actionIds.map(String) : [];
};

/** The log without what Undo took back and what a standing negate put back. */
function stillStanding<A extends LoggedAction>(actions: readonly A[]): A[] {
  const gone = new Set<string>();
  // Newest first, so an undone negate no longer hides what it had put back.
  for (const a of [...actions].reverse()) {
    if (gone.has(a.id.toString())) continue;
    if (a.actionType === 'UNDO' || a.actionType === 'NEGATE') for (const id of idsIn(a.payload)) gone.add(id);
  }
  return actions.filter((a) => !gone.has(a.id.toString()));
}

/** Where the current phase starts in the log. A battle is one phase however
 *  the phase buttons were pressed while it was open. */
function phaseStart(actions: readonly LoggedAction[], battleOpen: boolean): number {
  const lastOf = (is: (a: LoggedAction) => boolean) => {
    for (let i = actions.length - 1; i >= 0; i--) if (is(actions[i])) return i + 1;
    return 0;
  };
  const afterBattle = lastOf((a) => a.actionType === 'BATTLE_END' || a.actionType === 'END_TURN' || a.actionType === 'GAME_STARTED');
  if (!battleOpen) return Math.max(afterBattle, lastOf((a) => a.actionType === 'SET_PHASE'));
  for (let i = afterBattle; i < actions.length; i++) {
    const a = actions[i];
    if (a.actionType === 'ENTER_BATTLE' || (a.actionType === 'SET_PHASE' && read(a.payload).phase === 'battle')) return i + 1;
  }
  return afterBattle;
}

/** This phase's standing log, with the entry that began it: that may be the
 *  first card into battle. */
export function currentPhase<A extends LoggedAction>(actions: readonly A[], battleOpen: boolean): A[] {
  const log = stillStanding(actions);
  return log.slice(Math.max(0, phaseStart(log, battleOpen) - 1));
}

function putsInPlay(a: LoggedAction, card: { id: string; name: string }): boolean {
  const p = read(a.payload);
  if (a.actionType === 'ENTER_BATTLE') return p.cardInstanceId === card.id;
  if (a.actionType === 'MOVE_CARD') return p.cardInstanceId === card.id && IN_PLAY.has(p.to) && p.from !== p.to;
  // A batch logs names only.
  return a.actionType === 'MOVE_CARDS_BATCH' && IN_PLAY.has(p.toZone) && Array.isArray(p.cards)
    && p.cards.some((c: any) => c?.name === card.name);
}

/**
 * What can be put back when `card` is negated now: everything done this phase
 * since the card came into play, oldest first. `actions` must be this game's
 * log, oldest first.
 */
export function negatableActions<A extends LoggedAction>(
  actions: readonly A[],
  card: { id: string; name: string },
  battleOpen: boolean,
): A[] {
  const log = stillStanding(actions);
  const phase = log.slice(phaseStart(log, battleOpen));
  const entered = phase.findIndex((a) => putsInPlay(a, card));
  // A move within one kind of zone is a take: Territory to the other Territory.
  return phase.slice(entered + 1).filter((a) => PUT_BACK.has(a.actionType));
}
