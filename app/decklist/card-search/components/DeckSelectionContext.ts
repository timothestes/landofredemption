import React from "react";
import type { DeckZone } from "../types/deck";
import type { CardRef } from "../utils/zoneMoves";
import { FOIL_MARK, isFoil } from "@/lib/cards/foil";

/** One id per deck entry: its draggable id, lasso hit target, and selection key. */
export function selectionKey(zone: DeckZone, card: CardRef): string {
  return `${zone}:${card.name}|${card.set}${isFoil(card.imgFile ?? "") ? FOIL_MARK : ""}`;
}

export interface DeckSelection {
  selected: ReadonlySet<string>;
  toggle: (key: string) => void;
  /** True while the selection is being dragged, so every selected card dims. */
  isDraggingSelection: boolean;
}

/** Provided by DeckBuilderPanel; read by each deck card row. */
export const DeckSelectionContext = React.createContext<DeckSelection | null>(null);
