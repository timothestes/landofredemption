import { useEffect, useMemo, useRef, useState } from 'react';
import type { CardInstance, GameAction } from '@/lib/spacetimedb/module_bindings/types';
import type { Prevention, PreventionMotion } from '@/app/shared/utils/negatedStamp';
import { CRUMBLE_MS } from '@/app/shared/components/CardStamp';
import { cardInstanceToGameCard } from '../utils/cardAdapter';
import type { ForgeResolverMap } from '../utils/forgeResolver';
import { resolveTokenCard } from '@/lib/cards/cardAbilities';
import { findCard } from '@/lib/cards/lookup';
import { preventsInBattle, type BattlePrevents } from '../lib/preventNext';
import { overruled, standingNegates, type StandingNegates } from '../lib/standingNegate';
import { isLostSoul, type TableCard } from '../lib/tableCard';

const NO_BATTLE: BattlePrevents = { waiting: [], mass: [], hits: new Map() };
const NOTHING: BattlePrevents & { standing: StandingNegates['working']; cards: TableCard[] } = { ...NO_BATTLE, standing: [], cards: [] };

/**
 * The "prevent the next …" and "negate all …" abilities of the battle in
 * progress: which are working, and what to stamp on each card one has landed on. A card that
 * cannot be prevented or negated has its stamp only while it crumbles, and only for
 * someone who was watching: not after a reload.
 *
 * `standing` is what negates neutral cards or Lost Souls from a Territory, with
 * or without a battle (see standingNegate.ts).
 */
export function usePrevents({ enabled, battleActive, actions, actionsReady, zones, handSizes, attackerId, forgeResolver }: {
  enabled: boolean;
  battleActive: boolean;
  actions: readonly GameAction[];
  actionsReady: boolean;
  zones: readonly Record<string, CardInstance[]>[];
  /** How many cards each player holds, by player id. */
  handSizes: ReadonlyMap<string, number>;
  attackerId: bigint | undefined;
  forgeResolver?: ForgeResolverMap | null;
}) {
  const [mine, theirs] = zones;
  const { waiting, mass, hits, standing, cards } = useMemo(() => {
    if (!enabled || !actionsReady) return NOTHING;
    const cards: TableCard[] = [];
    for (const zone of [...Object.values(mine), ...Object.values(theirs)]) {
      for (const row of zone) {
        // A face-down card's text is nobody's business.
        if (row.isFlipped && row.zone === 'battle') continue;
        // Forge cards have blank text on the row; the viewer's grant fills it in.
        const card = cardInstanceToGameCard(row, [], 'player1', forgeResolver);
        cards.push({
          id: String(row.id),
          name: row.cardName,
          img: row.cardImgFile,
          ownerId: String(row.ownerId),
          zone: row.zone,
          type: card.type,
          alignment: card.alignment,
          // "Imitate" has the ability of the Lost Soul it copies.
          specialAbility: (row.imitatingName && findCard(row.imitatingName)?.specialAbility) || card.specialAbility,
          brigade: card.brigade,
          strength: card.strength,
          toughness: card.toughness,
          identifier: card.identifier,
          // Tokens made before their reference was filled in have none on the row.
          reference: card.reference || (row.isToken && resolveTokenCard(row.cardName)?.reference) || '',
          cardClass: card.cardClass,
          notes: row.notes,
          equippedTo: card.equippedTo,
          isMeek: row.isMeek,
          faceDown: row.isFlipped,
        });
      }
    }
    const battle = battleActive && attackerId !== undefined ? preventsInBattle(actions, cards, String(attackerId), handSizes) : NO_BATTLE;
    const standing = standingNegates(cards, overruled(actions), battle.hits);
    // The battle has the last word on its own cards and Lost Souls, but a stamp
    // that was already there does not come down again as the battle begins.
    const hits = new Map(standing.hits);
    for (const card of cards) {
      const hit = battle.hits.get(card.id);
      const was = hits.get(card.id);
      if (hit && card.zone !== 'territory' && !(was && was.result === hit.result && was.by === hit.by)) hits.set(card.id, hit);
    }
    return { ...battle, hits, standing: standing.working, cards };
  }, [enabled, battleActive, actions, actionsReady, mine, theirs, handSizes, attackerId, forgeResolver]);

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

  const preventionOf = (cardId: bigint): { prevention?: Prevention; preventionMotion?: PreventionMotion } => {
    const hit = hits.get(String(cardId));
    if (!hit) return {};
    const isFresh = fresh.has(`${cardId}@${hit.actionId}`);
    if (hit.result === 'resisted') return isFresh ? { prevention: hit.word, preventionMotion: 'crumbles' } : {};
    return { prevention: hit.result === 'maybe' ? `${hit.word}?` : hit.word, preventionMotion: isFresh ? 'lands' : undefined };
  };
  /** The cards that have just done something to another: "Humble" saved it, or "Pigs" negated it. */
  const acting = new Map<string, 'saves' | 'stops'>();
  for (const [id, hit] of hits) {
    if (!fresh.has(`${id}@${hit.actionId}`)) continue;
    if (hit.by) acting.set(hit.by, 'stops');
    if (hit.savedBy) acting.set(hit.savedBy, 'saves');
  }
  /** "Pigs" and the like that are negated, and by what. */
  const negatedSouls = cards.flatMap((card) => {
    const hit = isLostSoul(card) ? hits.get(card.id) : undefined;
    const by = hit?.result === 'stopped' && hit.actionId !== 'standing' && cards.find((c) => c.id === hit.by);
    return hit && by ? [{ card, by, actionId: hit.actionId }] : [];
  });
  return { waiting, mass, standing, preventionOf, acting, negatedSouls };
}
