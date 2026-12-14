"use client";

import { useId, useMemo, useState } from "react";
import type { Deck } from "../types/deck";
import { openingHandOdds, openingHandPairOdds, GOING_SECOND_HAND_SIZE } from "../utils/deckStats";
import {
  DEFAULT_OPENING_HAND_CATEGORY,
  OPENING_HAND_CATEGORIES,
  isInCategory,
  openingHandCaption,
  openingHandCategory,
} from "../utils/openingHandCategories";

interface OpeningHandOddsCardProps {
  deck: Deck;
  /** Surface colours, so the cell matches the alignment cells beside it. */
  className: string;
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="text-2xl font-bold tabular-nums leading-tight">{value}</div>
      <div className="text-[10px] uppercase tracking-wide opacity-70 leading-tight">{label}</div>
    </div>
  );
}

const SELECT_CLASS = "text-xs px-1.5 py-0.5 border border-border rounded bg-card";

export default function OpeningHandOddsCard({ deck, className }: OpeningHandOddsCardProps) {
  const [categoryId, setCategoryId] = useState(DEFAULT_OPENING_HAND_CATEGORY.id);
  // The category paired with the first one. Empty until the player asks for a pair.
  const [secondId, setSecondId] = useState("");
  const selectId = useId();
  const category = openingHandCategory(categoryId);
  const second = secondId ? openingHandCategory(secondId) : null;

  const { counts, chance, goingSecond } = useMemo(() => {
    const typeOf = (dc: Deck["cards"][number]) => dc.card.type;
    const isFirst = (dc: Deck["cards"][number]) => isInCategory(dc.card, category);
    if (!second) {
      const opening = openingHandOdds(deck.cards, typeOf, isFirst);
      const later = openingHandOdds(deck.cards, typeOf, isFirst, GOING_SECOND_HAND_SIZE);
      return {
        counts: { first: opening.matching, second: 0, both: 0, handCards: opening.handCards },
        chance: opening.chance,
        goingSecond: later.chance,
      };
    }
    const isSecond = (dc: Deck["cards"][number]) => isInCategory(dc.card, second);
    const { chance, ...counts } = openingHandPairOdds(deck.cards, typeOf, isFirst, isSecond);
    const later = openingHandPairOdds(deck.cards, typeOf, isFirst, isSecond, GOING_SECOND_HAND_SIZE);
    return { counts, chance, goingSecond: later.chance };
  }, [deck.cards, category, second]);

  const percent = (value: number) => (counts.handCards === 0 ? "—" : `${(value * 100).toFixed(1)}%`);

  return (
    <div className={`col-span-2 p-3 rounded-lg border-2 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 mb-1.5">
        <label htmlFor={selectId} className="text-xs font-semibold uppercase tracking-wide">
          In opening hand
        </label>
        {/* Reads as a sentence, "Hero and Good Weapon", and wraps a select at a time where it cannot fit. */}
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
          <div className="flex items-center gap-1.5">
            <select
              id={selectId}
              value={category.id}
              onChange={(e) => setCategoryId(e.target.value)}
              className={`${SELECT_CLASS} text-foreground`}
            >
              {OPENING_HAND_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            {second && <span className="text-xs opacity-70">and</span>}
          </div>
          {/* Unset, it is only as wide as "and…" (3em of text, 2.25rem of padding and border), so
              a card with room keeps one category on the title's row. A phone never has that
              room: there the selects sit under the title. No option is longer than the first
              select's longest, so set, it is never the wider of the two. */}
          <select
            aria-label="Pair with a second kind of card"
            value={second?.id ?? ""}
            onChange={(e) => setSecondId(e.target.value)}
            className={`${SELECT_CLASS} ${second ? "text-foreground" : "w-[calc(3em+2.25rem)] !pr-7 text-muted-foreground"}`}
          >
            <option value="">{second ? "no second card" : "and…"}</option>
            {OPENING_HAND_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.id === category.id ? "another" : c.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Figure label="Going first · 8 cards" value={percent(chance)} />
        <Figure label={`Going second · ${GOING_SECOND_HAND_SIZE} cards`} value={percent(goingSecond)} />
      </div>
      <div className="text-[10px] opacity-70 mt-1.5">{openingHandCaption(category, second, counts)}</div>
    </div>
  );
}
