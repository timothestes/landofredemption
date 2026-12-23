// A plain snapshot of a lesson table, read from one render's game state so
// every row in it comes from the same moment of the client cache.

import { numberRepeatedNames } from '@/app/learn/runner/repeatedNames';
import type { LessonSeat } from './lessonGate';

export interface LessonTableCard {
  /** The card row's id, as a string. */
  id: string;
  name: string;
  /** The seat the card was dealt to (the row's `originalOwnerId`). */
  homeSeat: LessonSeat;
  /** The seat that owns the card now. A rescued soul belongs to its rescuer. */
  ownerSeat: LessonSeat;
  zone: string;
  /** Order within a pile. In a deck, the lowest index is the top card. */
  zoneIndex: number;
  /** Owner-local position, 0 to 1. Null when the row's position is blank. */
  posX: number | null;
  posY: number | null;
  /** The note written on the card ("Negated"), or '' for none. */
  note: string;
  /** While the card is in battle: the zone it entered from, and its position
   *  there if it had one. '' and nulls anywhere else. */
  originZone: string;
  originPosX: number | null;
  originPosY: number | null;
  /** The id of the card this one is attached to (a weapon on its warrior), or '' for none. */
  attachedTo: string;
  /** The card lies face down. */
  isFlipped: boolean;
}

/** A request row: an ask for Action Priority, or to look through a deck. */
export interface LessonTableRequest {
  id: string;
  zone: string;
  /** '' for an ask or a look; the action's name for one that acts. */
  action: string;
  status: 'pending' | 'approved';
  /** The seat that asked. */
  fromSeat: LessonSeat;
}

export interface LessonTableSnapshot {
  cards: LessonTableCard[];
  requests: LessonTableRequest[];
  turnSeat: LessonSeat;
  turnNumber: number;
  phase: string;
  battleState: '' | 'active' | 'awaiting-soul';
  /** A card's width as a fraction of the battle zone's width, the value the
   *  table gives `battleSideOf`. 0 when the layout is not known. */
  battleCardRelW: number;
  /** A card's height as a fraction of the battle zone's height. 0 when the layout is not known. */
  battleCardRelH: number;
}

interface CardRowLike {
  id: bigint;
  cardName: string;
  zone: string;
  zoneIndex: bigint;
  posX: string;
  posY: string;
  ownerId: bigint;
  originalOwnerId: bigint;
  // Every card row has these. Optional so a caller with a cut-down row still fits.
  notes?: string;
  originZone?: string;
  originPosX?: string;
  originPosY?: string;
  /** 0n when the card is attached to nothing. */
  equippedToInstanceId?: bigint;
  /** True when the card lies face down. */
  isFlipped?: boolean;
}

interface TableStateLike {
  game?: { currentTurn: bigint; turnNumber: bigint; currentPhase: string; battleState: string } | undefined;
  myPlayer?: { id: bigint; seat: bigint } | undefined;
  opponentPlayer?: { id: bigint; seat: bigint } | undefined;
  myCards: Record<string, CardRowLike[]>;
  opponentCards: Record<string, CardRowLike[]>;
  /** The game's ZoneSearchRequest rows. */
  zoneSearchRequests?: Array<{ id: bigint; requesterId: bigint; zone: string; status: string; action: string }>;
}

const toSeat = (seat: bigint | undefined): LessonSeat => (seat === 1n ? 1 : 0);
const toPos = (value: string): number | null => {
  if (value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/**
 * Build the snapshot from a `useGameState` result. Returns null until the
 * game and both seats have arrived. Pass `battleCardRelW` from the canvas
 * handle (`getBattleCardRelWidth()`) when the reader needs battle sides, and
 * `battleCardRelH` too when it places cards there.
 */
export function readLessonTable(state: TableStateLike, battleCardRelW = 0, battleCardRelH = 0): LessonTableSnapshot | null {
  const { game, myPlayer, opponentPlayer } = state;
  if (!game || !myPlayer || !opponentPlayer) return null;

  const seatOf = (playerId: bigint, fallback: LessonSeat): LessonSeat =>
    playerId === myPlayer.id ? toSeat(myPlayer.seat)
      : playerId === opponentPlayer.id ? toSeat(opponentPlayer.seat)
      : fallback;

  const cards: LessonTableCard[] = [];
  for (const [byZone, player] of [[state.myCards, myPlayer], [state.opponentCards, opponentPlayer]] as const) {
    const ownerSeat = toSeat(player.seat);
    for (const rows of Object.values(byZone)) {
      for (const row of rows) {
        cards.push({
          id: String(row.id),
          name: row.cardName,
          homeSeat: seatOf(row.originalOwnerId, ownerSeat),
          ownerSeat,
          zone: row.zone,
          zoneIndex: Number(row.zoneIndex),
          posX: toPos(row.posX),
          posY: toPos(row.posY),
          note: row.notes ?? '',
          originZone: row.originZone ?? '',
          originPosX: toPos(row.originPosX ?? ''),
          originPosY: toPos(row.originPosY ?? ''),
          attachedTo: row.equippedToInstanceId ? String(row.equippedToInstanceId) : '',
          isFlipped: row.isFlipped === true,
        });
      }
    }
  }

  // A refused request is deleted, so a row is pending or approved.
  const requests: LessonTableRequest[] = (state.zoneSearchRequests ?? []).flatMap((r) =>
    r.status === 'pending' || r.status === 'approved'
      ? [{ id: String(r.id), zone: r.zone, action: r.action, status: r.status, fromSeat: seatOf(r.requesterId, 0) }]
      : [],
  );

  const battleState = game.battleState === 'active' || game.battleState === 'awaiting-soul' ? game.battleState : '';
  return {
    // Tokens share one name; the lesson tells them apart by number.
    cards: numberRepeatedNames(cards),
    requests,
    turnSeat: toSeat(game.currentTurn),
    turnNumber: Number(game.turnNumber),
    phase: game.currentPhase,
    battleState,
    battleCardRelW,
    battleCardRelH,
  };
}
