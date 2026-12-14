'use client';

import { useEffect, useRef } from 'react';
import { getAbilitiesForCard, type CardAbility } from '@/lib/cards/cardAbilities';
import {
  showCardChoicePrompt,
  dismissCardChoicePrompt,
} from '@/app/shared/components/CardChoicePrompt';
import { cardEnteringAlone, isInPlay, type CardForPrompt } from './cardEnterPlayPromptCore';

interface Args {
  cards: CardForPrompt[];
  onChoose: (instanceId: string, abilityIndex: number) => void;
  enabled?: boolean;
}

/**
 * Watches a list of locally-owned cards and, when one of them transitions
 * from `hand` into a play zone on its own, shows an interactive prompt offering
 * each `set_card_outline` ability defined for that card. Dismisses the prompt
 * automatically when the card leaves play (or is removed entirely).
 *
 * The hook is generic — any card whose registry entry contains
 * `set_card_outline` abilities will trigger a prompt on play. Three Woes is
 * the v1 target.
 */
export function useCardEnterPlayPrompt({ cards, onChoose, enabled = true }: Args) {
  const prevZonesRef = useRef<Map<string, string>>(new Map());
  const isInitialRef = useRef(true);
  const onChooseRef = useRef(onChoose);
  onChooseRef.current = onChoose;

  useEffect(() => {
    const currentZones = new Map(cards.map(c => [c.instanceId, c.zone]));

    if (!enabled) {
      prevZonesRef.current = currentZones;
      isInitialRef.current = false;
      return;
    }

    const prevZones = prevZonesRef.current;

    if (isInitialRef.current) {
      prevZonesRef.current = currentZones;
      isInitialRef.current = false;
      return;
    }

    const card = cardEnteringAlone(prevZones, cards);
    if (card) {
      const choices = getAbilitiesForCard(card.cardName)
        .map((ability, index) => ({ ability, index }))
        .filter(
          (entry): entry is {
            ability: Extract<CardAbility, { type: 'set_card_outline' }>;
            index: number;
          } => entry.ability.type === 'set_card_outline',
        )
        .map(({ ability, index }) => ({
          label: ability.label,
          color: ability.color,
          onClick: () => {
            onChooseRef.current(card.instanceId, index);
            dismissCardChoicePrompt(card.instanceId);
          },
        }));

      if (choices.length > 0) {
        showCardChoicePrompt({
          key: card.instanceId,
          message: card.cardName,
          choices,
        });
      }
    }

    for (const c of cards) {
      if (isInPlay(prevZones.get(c.instanceId) ?? '') && !isInPlay(c.zone)) {
        dismissCardChoicePrompt(c.instanceId);
      }
    }

    for (const instanceId of prevZones.keys()) {
      if (!currentZones.has(instanceId)) {
        dismissCardChoicePrompt(instanceId);
      }
    }

    prevZonesRef.current = currentZones;
  }, [cards, enabled]);
}
