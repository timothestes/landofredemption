"use client";

import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import { createClient } from "@/utils/supabase/client";
import {
  mergePauseFields,
  pauseFailureMessage,
  type PauseFields,
} from "@/lib/tournament/roundTimer";

// realtime-js hands back an existing channel for a topic it still holds, and
// removeChannel only lets go once the server confirms; subscribing that old
// channel again does nothing. A fresh topic per subscription avoids it.
let channelSeq = 0;

type RoundState = {
  round_number?: number | null;
  started_at?: string | null;
  is_completed?: boolean | null;
  paused_at?: string | null;
} | null;

interface Options {
  tournamentId: string | null | undefined;
  /** The host page's current round (its `latestRound`). */
  round: RoundState;
  setRound: Dispatch<SetStateAction<any>>;
  /** Re-read the tournament, and with it the round, after a failure or a stale tab. */
  refetch: () => void;
  onError: (message: string) => void;
}

/**
 * Pause/Resume for the host's round timer (migration 137). Returns the toggle
 * for the button, and keeps the pause in step when another of the host's
 * devices presses it, so a laptop with sound on doesn't alert at the old end.
 */
export function useRoundPause({ tournamentId, round, setRound, refetch, onError }: Options) {
  // Every re-read and every toggle takes a number; only the newest may write,
  // so a slow, older read can't undo a newer pause or resume.
  const seqRef = useRef(0);
  const latest = useRef({ round, setRound, refetch, onError });
  latest.current = { round, setRound, refetch, onError };

  const apply = useCallback((row: PauseFields, seq: number) => {
    if (seq !== seqRef.current) return;
    latest.current.setRound((prev: RoundState) => mergePauseFields(prev, row));
  }, []);

  const activeRound =
    round?.started_at && !round.is_completed ? (round.round_number ?? null) : null;

  useEffect(() => {
    if (!tournamentId || activeRound == null) return;
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;

    // Re-read through PostgREST rather than trusting the realtime payload's
    // timestamp format. select("*") so a database without the columns reads
    // as never paused instead of failing.
    const reread = async () => {
      const seq = ++seqRef.current;
      const { data } = await supabase
        .from("rounds")
        .select("*")
        .eq("tournament_id", tournamentId)
        .eq("round_number", activeRound)
        .maybeSingle();
      if (cancelled || !data) return;
      apply(
        {
          round_number: data.round_number,
          paused_at: data.paused_at ?? null,
          paused_ms: data.paused_ms ?? 0,
        },
        seq,
      );
    };

    (async () => {
      // Same as the projector board: postgres_changes only delivers rows the
      // socket's JWT may read, so apply the host's token before subscribing.
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      if (data.session?.access_token) {
        await supabase.realtime.setAuth(data.session.access_token);
        if (cancelled) return;
      }
      channel = supabase
        .channel(`round-pause:${tournamentId}:${++channelSeq}`)
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "rounds",
            filter: `tournament_id=eq.${tournamentId}`,
          },
          () => reread(),
        )
        // Every SUBSCRIBED, reconnects included: a pause may have happened
        // while the socket was down.
        .subscribe((status) => {
          if (status === "SUBSCRIBED") reread();
        });
    })();

    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
  }, [tournamentId, activeRound, apply]);

  return useCallback(async () => {
    const current = latest.current.round;
    if (!tournamentId || !current) return;
    const action = current.paused_at ? "resume" : "pause";
    const seq = ++seqRef.current;
    const { data, error } = await createClient().rpc(
      action === "pause" ? "pause_round" : "resume_round",
      { p_tournament_id: tournamentId },
    );
    if (error || !data) {
      latest.current.onError(pauseFailureMessage(action, error?.code));
      latest.current.refetch();
      return;
    }
    // A stale tab acts on the event's real current round; show that round
    // rather than merging its pause into the old one's clock.
    if (data.round_number !== latest.current.round?.round_number) {
      latest.current.refetch();
      return;
    }
    apply(
      { round_number: data.round_number, paused_at: data.paused_at, paused_ms: data.paused_ms },
      seq,
    );
  }, [tournamentId, apply]);
}
