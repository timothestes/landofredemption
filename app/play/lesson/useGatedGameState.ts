'use client';

import { useRef } from 'react';
import {
  LESSON_GATE_CLOSED,
  gateActions,
  type GateTableView,
  type LessonGate,
  type LessonSeat,
} from './lessonGate';

/** The part of useGameState's result the gate reads. */
interface GateStateLike {
  myPlayer?: { id: bigint; seat: bigint } | undefined;
  opponentPlayer?: { id: bigint; seat: bigint } | undefined;
  myCards: Record<string, Array<{ id: bigint; zone: string }>>;
  opponentCards: Record<string, Array<{ id: bigint; zone: string }>>;
  battleAttackerSeat?: string;
  game?: { currentPhase: string } | undefined;
  zoneSearchRequests?: Array<{ id: bigint; requesterId: bigint; targetPlayerId: bigint; zone: string; status: string; action: string }>;
}

const toSeat = (seat: bigint | undefined): LessonSeat => (seat === 1n ? 1 : 0);

/** What the gate's judgement needs, read from a game-state snapshot. In a
 *  lesson `myPlayer` is always the learner (the board never flips). */
export function gateViewOf(state: GateStateLike): GateTableView {
  const mySeat = toSeat(state.myPlayer?.seat);
  const otherSeat: LessonSeat = mySeat === 0 ? 1 : 0;
  const seatOfPlayer = (playerId: string): LessonSeat | undefined =>
    state.myPlayer && String(state.myPlayer.id) === playerId ? mySeat
      : state.opponentPlayer && String(state.opponentPlayer.id) === playerId ? otherSeat
      : undefined;
  return {
    mySeat,
    battleAttackerSeat: state.battleAttackerSeat ?? '',
    currentPhase: state.game?.currentPhase,
    seatOfPlayer,
    findRequest: (requestId) => {
      const r = state.zoneSearchRequests?.find((x) => String(x.id) === requestId);
      return r && {
        zone: r.zone,
        action: r.action,
        status: r.status,
        requesterSeat: seatOfPlayer(String(r.requesterId)),
        targetSeat: seatOfPlayer(String(r.targetPlayerId)),
      };
    },
    findCard: (cardId) => {
      for (const [cards, ownerSeat] of [[state.myCards, mySeat], [state.opponentCards, otherSeat]] as const) {
        for (const zoneCards of Object.values(cards)) {
          const card = zoneCards.find((c) => String(c.id) === cardId);
          if (card) return { zone: card.zone, ownerSeat };
        }
      }
      return undefined;
    },
  };
}

/**
 * Game state whose actions ask the lesson gate first. With no gate (every
 * game that is not a lesson) the state comes back untouched.
 *
 * The wrapped functions are created once and keep their identity for the life
 * of the component, reading the latest state and gate when called.
 */
export function useGatedGameState<T extends GateStateLike>(state: T, gate: LessonGate | null | undefined): T {
  const latest = useRef({ state, gate });
  latest.current = { state, gate };

  const wrappersRef = useRef<Record<string, unknown> | null>(null);
  if (!gate) return state;

  if (!wrappersRef.current) {
    const names = (Object.keys(state) as Array<keyof T & string>).filter(
      (key) => typeof state[key] === 'function',
    );
    wrappersRef.current = gateActions<T>(names, () => ({
      actions: latest.current.state,
      gate: latest.current.gate ?? LESSON_GATE_CLOSED,
      view: gateViewOf(latest.current.state),
    }));
  }
  return { ...state, ...wrappersRef.current } as T;
}
