import { useEffect, useMemo, useRef, useState } from 'react';
import type { CardInstance, GameAction } from '@/lib/spacetimedb/module_bindings/types';
import type { GameCardNodeProps } from '@/app/shared/components/GameCardNode';
import { CRUMBLE_MS } from '@/app/shared/components/CardStamp';
import { tableCardOf } from '../utils/tableCardOf';
import type { ForgeResolverMap } from '../utils/forgeResolver';
import { asksFor, optionsOver, woesOver, type Ask } from '../lib/asks';
import { preventsInBattle, type BattlePrevents } from '../lib/preventNext';
import { activeRestricts, type Restricting } from '../lib/restricts';
import type { TableCard } from '../lib/tableCard';
import { undoneTosses, type UndoneToss } from '../lib/toss';

const NOTHING: BattlePrevents & { cards: TableCard[]; asks: Ask[]; over: string[]; restricts: Restricting[]; undone: UndoneToss[] } = {
  undone: [],
  restricts: [],
  asks: [], over: [], waiting: [], mass: [], standing: [], hits: new Map(), cards: [], table: { battle: [], others: [] }, plays: [], arrivals: new Map(), stands: () => false };

const IN_PLAY = ['battle', 'territory', 'land-of-bondage'];

/** `last` once its battle is over: only what works without one is left of it. */
const afterBattle = (last: typeof NOTHING): typeof NOTHING => {
  const fought = new Set(last.table.battle.map((c) => c.id));
  return { ...last, asks: [], waiting: [], mass: last.mass.filter((m) => !fought.has(m.card.id)), undone: [], hits: new Map([...last.hits].filter(([id]) => !fought.has(id))) };
};

/**
 * The "prevent the next …" and "negate all …" abilities of the battle in
 * progress: which are working, and what to stamp on each card one has landed on. A card that
 * cannot be prevented or negated has its stamp only while it crumbles, and only for
 * someone who was watching: not after a reload.
 *
 * A negated card outside the battle is only dimmed. The stamp is for the battle.
 *
 */
export function usePrevents({ enabled, battleActive, actions, actionsReady, zones, travelingIds, handSizes, attackerId, forgeResolver, phase, asked }: {
  enabled: boolean;
  battleActive: boolean;
  actions: readonly GameAction[];
  actionsReady: boolean;
  /** Without the cards that are on their way from one place to another. */
  zones: readonly Record<string, CardInstance[]>[];
  /** Those cards, with the zone each comes from. */
  travelingIds: ReadonlyMap<string, string>;
  /** How many cards each player holds, by player id. */
  handSizes: ReadonlyMap<string, number>;
  attackerId: bigint | undefined;
  forgeResolver?: ForgeResolverMap | null;
  phase: string;
  /** The player to put questions to; none for a spectator. */
  asked?: { me: string; myTurn: boolean };
}) {
  const { me, myTurn } = asked ?? {};
  const [mine, theirs] = zones;
  // A card on its way from one place in play to another is on neither, and all it
  // negates would come back for that second. Until it lands, everything stays as it was.
  const onTheWay = [...travelingIds.values()].some((from) => IN_PLAY.includes(from));
  const lastRef = useRef({ now: NOTHING, battleActive: false });
  const { waiting, mass, hits, standing, cards, asks, over, restricts, table, undone, plays } = useMemo(() => {
    if (!enabled || !actionsReady) return NOTHING;
    const last = lastRef.current;
    if (onTheWay && last.now !== NOTHING) return last.battleActive && !battleActive ? afterBattle(last.now) : last.now;
    const cards: TableCard[] = [];
    for (const zone of [...Object.values(mine), ...Object.values(theirs)]) {
      for (const row of zone) {
        // A face-down card's text is nobody's business.
        if (row.isFlipped && row.zone === 'battle') continue;
        cards.push(tableCardOf(row, forgeResolver));
      }
    }
    const attackerOwnerId = battleActive && attackerId !== undefined ? String(attackerId) : undefined;
    const now = preventsInBattle(actions, cards, attackerOwnerId, handSizes);
    const restricts = activeRestricts({ now, cards, actions, players: [...handSizes.keys()], attackerId: attackerOwnerId, phase });
    const undone = undoneTosses(actions, attackerOwnerId, now);
    if (me === undefined) return { ...now, cards, restricts, undone, asks: [], over: [] };
    const context = { actions, cards, attackerOwnerId, handSizes, me, now, phase, myTurn: myTurn! };
    return { ...now, cards, restricts, undone, asks: asksFor(context), over: [...woesOver(context), ...optionsOver(context)] };
  }, [enabled, onTheWay, battleActive, actions, actionsReady, mine, theirs, handSizes, attackerId, forgeResolver, me, phase, myTurn]);

  useEffect(() => {
    if (enabled && actionsReady && !onTheWay) lastRef.current = { now: { waiting, mass, hits, standing, cards, asks, over, restricts, table, undone, plays, arrivals: new Map(), stands: () => false }, battleActive };
  });

  // The hits that happened while this player was watching, for a moment each.
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const seenRef = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!actionsReady) return;
    const keys = [...hits].map(([id, hit]) => `${id}@${hit.actionId}`);
    const seen = seenRef.current;
    // What negates from a Territory can stop and start again, and then its stamps land again.
    seenRef.current = new Set([...[...(seen ?? [])].filter((key) => !key.endsWith('@standing')), ...keys]);
    const added = seen ? keys.filter((key) => !seen.has(key)) : [];
    if (added.length === 0) return;
    setFresh((now) => new Set([...now, ...added]));
    setTimeout(() => setFresh((now) => new Set([...now].filter((key) => !added.includes(key)))), CRUMBLE_MS + 100);
  }, [hits, actionsReady]);

  const inBattle = useMemo(() => new Set(cards.filter((c) => c.zone === 'battle').map((c) => c.id)), [cards]);
  const sources = useMemo(() => new Set([...standing, ...mass].filter((s) => s.effect.sure).map((s) => s.card.id)), [standing, mass]);
  /** What waits for the next card, and what the table is not sure of. */
  const mayStop = useMemo(() => new Set([...waiting.map((w) => w.card.id), ...mass.filter((m) => !m.effect.sure).map((m) => m.card.id)]), [waiting, mass]);
  /** `pointedAt`: the card under the mouse, or tapped. What it negates, and what negates it, is outlined. */
  const marksOf = (id: string, pointedAt: string | null): Pick<GameCardNodeProps, 'prevention' | 'preventionMotion' | 'negated' | 'negates' | 'mayNegate' | 'negationLink'> => {
    const hit = hits.get(id);
    const pointedHit = pointedAt === null ? undefined : hits.get(pointedAt);
    const negationLink = (pointedHit?.result === 'stopped' && pointedHit.by === id) || (hit?.result === 'stopped' && pointedAt !== null && hit.by === pointedAt);
    const marks = { negates: sources.has(id), mayNegate: mayStop.has(id), negationLink };
    if (!hit) return marks;
    const isFresh = fresh.has(`${id}@${hit.actionId}`);
    if (hit.result === 'resisted') return isFresh ? { ...marks, prevention: hit.word, preventionMotion: 'crumbles' } : marks;
    const sure = hit.result === 'stopped';
    if (!inBattle.has(id)) return { ...marks, negated: sure };
    return { ...marks, prevention: sure ? hit.word : `${hit.word}?`, preventionMotion: isFresh ? 'lands' : undefined, negated: sure };
  };
  /** What the card menu says about a card: that it is negated, and by what. */
  const negatedBy = (id: string) => {
    const hit = hits.get(id);
    if (!hit || hit.result === 'resisted') return undefined;
    const maybe = hit.result === 'maybe';
    // Outside the battle a doubt is not shown.
    return maybe && !inBattle.has(id) ? undefined : { word: hit.word, maybe, by: cards.find((c) => c.id === hit.by) };
  };
  /** The cards that have just done something to another: "Humble" saved it, or "Pigs" negated it. */
  const acting = new Map<string, 'saves' | 'stops'>();
  for (const [id, hit] of hits) {
    if (!fresh.has(`${id}@${hit.actionId}`)) continue;
    if (hit.by) acting.set(hit.by, 'stops');
    if (hit.savedBy) acting.set(hit.savedBy, 'saves');
  }
  return { marksOf, negatedBy, acting, asks, over, restricts, table, cards, undone, plays };
}
