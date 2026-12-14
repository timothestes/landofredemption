"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Deck builder "Show Collection" preference: whether owned counts are drawn on
 * cards and in the card modal. On until the player turns it off.
 */
const KEY = "deck-show-collection";
const EVENT = "deck-show-collection-change";

function getSnapshot(): boolean {
  return localStorage.getItem(KEY) !== "false";
}

function getServerSnapshot(): boolean {
  return true;
}

function subscribe(callback: () => void): () => void {
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function useShowCollection(): [boolean, (value: boolean) => void] {
  const showCollection = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const setShowCollection = useCallback((value: boolean) => {
    localStorage.setItem(KEY, String(value));
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return [showCollection, setShowCollection];
}
