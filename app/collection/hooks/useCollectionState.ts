"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Card } from "../../decklist/card-search/utils";
import {
  bulkImportCollectionAction,
  clearCollectionAction,
  loadCollectionAction,
  markCardsOwnedAction,
  setCollectionCardQuantityAction,
  undoMarkOwnedAction,
  type CollectionCardRow,
  type MarkedOwnedRow,
} from "../actions";

export function cardFullKey(card: Pick<Card, "name" | "set" | "imgFile">): string {
  return `${card.name}|${card.set}|${card.imgFile}`;
}

const PERSIST_DEBOUNCE_MS = 600;

/**
 * Client state for the user's collection: a Map of fullKey -> quantity with
 * optimistic updates and per-card debounced persistence. The full collection
 * is loaded once (server action paginates past the 1000-row limit).
 *
 * Pass `enabled: false` to skip loading (e.g. signed-out users in the deck
 * builder); `isAvailable` is true once a load has succeeded.
 */
export function useCollectionState({ enabled = true }: { enabled?: boolean } = {}) {
  const [quantities, setQuantities] = useState<Map<string, number>>(new Map());
  const [isLoading, setIsLoading] = useState(enabled);
  const [isAvailable, setIsAvailable] = useState(false);
  const [pendingSaves, setPendingSaves] = useState(0);
  const [syncError, setSyncError] = useState<string | null>(null);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const latestQtyRef = useRef<Map<string, { card: Card; quantity: number }>>(new Map());

  /** `isStale` drops a load that finishes after a newer one has been shown. */
  const load = useCallback(async (isStale: () => boolean) => {
    setIsLoading(true);
    try {
      const result = await loadCollectionAction();
      if (isStale()) return;
      if (result.success) {
        const map = new Map<string, number>();
        for (const row of result.cards) {
          map.set(`${row.card_name}|${row.card_set}|${row.card_img_file}`, row.quantity);
        }
        setQuantities(map);
        setIsAvailable(true);
        setSyncError(null);
      } else {
        setSyncError(result.error || "Failed to load collection");
      }
    } catch {
      // Aborted (e.g. by a concurrent client navigation) or network error.
      // The watchdog effect below will retry while still enabled.
      if (!isStale()) setSyncError("Failed to load collection");
    } finally {
      setIsLoading(false);
    }
  }, []);
  const reload = useCallback(() => load(() => false), [load]);

  // Load on enable, then keep retrying until the collection is actually
  // available. In the deck builder, the first load races with the deck's
  // router.replace navigation, which can abort the server action; a single
  // attempt would leave the collection permanently unavailable. Retry a
  // bounded number of times until isAvailable flips true.
  useEffect(() => {
    if (!enabled || isAvailable) return;
    let attempts = 0;
    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      attempts++;
      load(() => cancelled);
    };
    run();
    const interval = setInterval(() => {
      if (cancelled || isAvailable || attempts >= 5) {
        clearInterval(interval);
        return;
      }
      run();
    }, 1200);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [enabled, isAvailable, load]);

  const persistCard = useCallback(async (key: string) => {
    const pending = latestQtyRef.current.get(key);
    if (!pending) return;
    latestQtyRef.current.delete(key);
    setPendingSaves((n) => n + 1);
    const { card, quantity } = pending;
    const result = await setCollectionCardQuantityAction(
      card.name,
      card.set,
      card.imgFile,
      quantity
    );
    setPendingSaves((n) => n - 1);
    if (!result.success) {
      setSyncError(result.error || "Failed to save change");
    }
  }, []);

  // Leaving inside the debounce saves what is waiting instead of dropping it.
  // A link unmounts the page, so the normal save still works. A refresh or a
  // closed tab cancels server actions, so that goes out as a beacon.
  useEffect(() => {
    const timers = timersRef.current;
    const latest = latestQtyRef.current;
    const stopTimers = () => {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    };
    const onPageHide = () => {
      if (latest.size === 0) return;
      stopTimers();
      const cards = [...latest.values()].map(({ card, quantity }) => ({
        name: card.name,
        set: card.set,
        imgFile: card.imgFile,
        quantity,
      }));
      latest.clear();
      navigator.sendBeacon("/api/collection/save", JSON.stringify({ cards }));
    };
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      stopTimers();
      for (const key of [...latest.keys()]) persistCard(key);
    };
  }, [persistCard]);

  const setQuantity = useCallback(
    (card: Card, quantity: number) => {
      // Until the real counts are in, any count would be worked out from zero
      // and saved over the true one.
      if (!isAvailable) return;
      const clamped = Math.max(0, Math.min(9999, Math.floor(quantity) || 0));
      const key = cardFullKey(card);

      setQuantities((prev) => {
        const next = new Map(prev);
        if (clamped <= 0) next.delete(key);
        else next.set(key, clamped);
        return next;
      });

      latestQtyRef.current.set(key, { card, quantity: clamped });
      const existing = timersRef.current.get(key);
      if (existing) clearTimeout(existing);
      timersRef.current.set(
        key,
        setTimeout(() => {
          timersRef.current.delete(key);
          persistCard(key);
        }, PERSIST_DEBOUNCE_MS)
      );
    },
    [isAvailable, persistCard]
  );

  const adjustQuantity = useCallback(
    (card: Card, delta: number) => {
      const key = cardFullKey(card);
      const current = quantities.get(key) || 0;
      setQuantity(card, current + delta);
    },
    [quantities, setQuantity]
  );

  const importRows = useCallback(
    async (rows: { card: Card; quantity: number }[], mode: "merge" | "replace") => {
      const payload: CollectionCardRow[] = rows.map(({ card, quantity }) => ({
        card_name: card.name,
        card_set: card.set,
        card_img_file: card.imgFile,
        quantity,
      }));
      const result = await bulkImportCollectionAction(payload, mode);
      if (result.success) {
        await reload();
      }
      return result;
    },
    [reload]
  );

  // Bulk "mark as owned" is one server call, not a setQuantity per card. The
  // map is patched from what the server actually created rather than
  // reloaded, so a per-card edit still waiting to save isn't overwritten.
  const markOwned = useCallback(async (cards: Card[]) => {
    const result = await markCardsOwnedAction(cards.map(cardFullKey));
    if (result.added.length) {
      setQuantities((prev) => {
        const next = new Map(prev);
        for (const { key } of result.added) if (!next.has(key)) next.set(key, 1);
        return next;
      });
    }
    if (!result.success) setSyncError(result.error || "Failed to add cards");
    return result;
  }, []);

  // Undo skips any card changed since the bulk add (no longer 1, or a save
  // pending); the server re-checks quantity = 1 before deleting.
  const undoMarkOwned = useCallback(
    async (added: MarkedOwnedRow[]) => {
      const ids = added
        .filter(({ key }) => quantities.get(key) === 1 && !latestQtyRef.current.has(key))
        .map(({ id }) => id);
      const result = await undoMarkOwnedAction(ids);
      if (result.removed.length) {
        setQuantities((prev) => {
          const next = new Map(prev);
          for (const key of result.removed) next.delete(key);
          return next;
        });
      }
      if (!result.success) setSyncError(result.error || "Failed to undo");
      return result;
    },
    [quantities]
  );

  const clearCollection = useCallback(async () => {
    const result = await clearCollectionAction();
    if (result.success) {
      setQuantities(new Map());
    } else {
      setSyncError(result.error || "Failed to clear collection");
    }
    return result;
  }, []);

  return {
    quantities,
    isLoading,
    isAvailable,
    isSaving: pendingSaves > 0,
    syncError,
    setQuantity,
    adjustQuantity,
    importRows,
    markOwned,
    undoMarkOwned,
    clearCollection,
    reload,
  };
}
