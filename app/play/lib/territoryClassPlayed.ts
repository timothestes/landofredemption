import { classIsTerritory } from '@/lib/cards/lookup';

/**
 * Has a player played a territory class Enhancement this turn?
 *
 * REG 11.1: "limit 1 territory class Enhancement played via game rule each
 * turn", with the Preparation and Discard Phases sharing the limit. One played
 * in battle is a regular Enhancement and is outside it.
 *
 * The table does not enforce the limit. This reads the move log so each
 * Territory can show that the play has been made.
 */

/** A card that goes back to hand this soon after it was put down, in the same
 *  phase, was a change of mind and not a play. */
export const TAKE_BACK_MS = 5000;

export interface LoggedAction {
  playerId: bigint;
  actionType: string;
  payload: string;
  phase: string;
  timestamp: { microsSinceUnixEpoch: bigint };
}

/**
 * An Enhancement with the Territory class, by its type and class as the card
 * data spells them ("GE", "Territory, Star") or as a Forge card does ("Good
 * Enhancement", "Territory/Star").
 *
 * A card that is a character on its other half ("GE/Hero") is left out: put
 * down in Territory it is most often the character, and the table cannot tell
 * which half was played.
 */
export function isTerritoryClassEnhancement(type: string | undefined, cardClass: string | undefined): boolean {
  const parts = (type ?? '').split('/').map((part) => part.trim().toLowerCase());
  if (parts.some((part) => /hero|character/.test(part))) return false;
  if (!parts.some((part) => /^(ge|ee|covenant|curse)$|enhancement/.test(part))) return false;
  return classIsTerritory(cardClass);
}

/** The log entries a turn begins at: the first turn, and every one after it. */
const TURN_STARTS = new Set(['GAME_STARTED', 'END_TURN']);

interface LoggedMove {
  name: string;
  img: string;
  from: string;
  to: string;
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

/** The entries an Undo took back; none for any other entry. */
function undoneBy(action: LoggedAction): LoggedAction[] {
  if (action.actionType !== 'UNDO') return [];
  try {
    const { undone } = JSON.parse(action.payload);
    if (!Array.isArray(undone)) return [];
    return undone.map((u) => ({ ...action, actionType: text(u?.actionType), payload: text(u?.payload) }));
  } catch {
    return [];
  }
}

/** The card moves one log entry records. A drag of the player's own cards is
 *  logged as a batch, even for one card; a drop onto another card is logged as
 *  a single move. */
function movesIn(action: LoggedAction): LoggedMove[] {
  if (action.actionType !== 'MOVE_CARD' && action.actionType !== 'MOVE_CARDS_BATCH') return [];
  let data: Record<string, unknown>;
  try {
    const parsed = JSON.parse(action.payload);
    if (!parsed || typeof parsed !== 'object') return [];
    data = parsed;
  } catch {
    return [];
  }
  if (action.actionType === 'MOVE_CARD') {
    return [{ name: text(data.cardName), img: text(data.cardImgFile), from: text(data.from), to: text(data.to) }];
  }
  if (!Array.isArray(data.cards)) return [];
  return data.cards.map((card) => ({
    name: text(card?.name),
    img: text(card?.img),
    from: text(card?.from),
    to: text(data.toZone),
  }));
}

/**
 * True when `playerId` has put a territory class Enhancement from hand into a
 * Territory during the current turn and not taken it straight back.
 *
 * - The current turn is everything logged since the last END_TURN, or since
 *   GAME_STARTED on the first turn (cards can be moved during the pre-game,
 *   before it). The game's turn number is no use here: it goes up once a
 *   round, so both players' turns share one.
 * - A card that lands in the battle, or is put down during the Battle Phase,
 *   does not count.
 * - A card that returns to hand within TAKE_BACK_MS, in the phase it was put
 *   down in, does not count. Later than that it was played: an ability that
 *   returns it to hand does not give the play back.
 * - A play taken back with Undo does not count, however late.
 *
 * `actions` must be oldest first. `isPlayable` says whether the card a log
 * entry names is a territory class Enhancement.
 */
export function playedTerritoryClassEnhancement(
  actions: readonly LoggedAction[],
  playerId: bigint,
  isPlayable: (name: string, img: string) => boolean,
): boolean {
  const takeBackMicros = BigInt(TAKE_BACK_MS * 1000);
  const plays: { name: string; img: string; phase: string; at: bigint }[] = [];

  let turnStart = actions.length;
  while (turnStart > 0 && !TURN_STARTS.has(actions[turnStart - 1].actionType)) turnStart--;

  for (let n = turnStart; n < actions.length; n++) {
    const action = actions[n];
    if (action.playerId !== playerId) continue;
    const at = action.timestamp.microsSinceUnixEpoch;
    for (const move of undoneBy(action).flatMap(movesIn)) {
      if (move.from !== 'hand' || move.to !== 'territory') continue;
      const i = plays.map((play) => play.name === move.name && play.img === move.img).lastIndexOf(true);
      if (i !== -1) plays.splice(i, 1);
    }
    for (const move of movesIn(action)) {
      if (move.from === 'hand' && move.to === 'territory') {
        if (action.phase !== 'battle' && isPlayable(move.name, move.img)) {
          plays.push({ name: move.name, img: move.img, phase: action.phase, at });
        }
      } else if (move.from === 'territory' && move.to === 'hand') {
        for (let i = plays.length - 1; i >= 0; i--) {
          const play = plays[i];
          if (
            play.name === move.name &&
            play.img === move.img &&
            play.phase === action.phase &&
            at - play.at <= takeBackMicros
          ) {
            plays.splice(i, 1);
            break;
          }
        }
      }
    }
  }
  return plays.length > 0;
}
