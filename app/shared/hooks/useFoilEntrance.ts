'use client';

import { useEffect, useRef, useState } from 'react';
import { FOIL_ENTRANCE_SECONDS } from '../components/FoilOverlay';
import { takeNewFoils } from './foilEntranceCore';

/**
 * Ids of the foils to brighten now: each copy once per game, the first time it is
 * in a territory. Foils already there when the page loads count as seen.
 */
export function useFoilEntrance(
  territoryCards: Parameters<typeof takeNewFoils>[0],
  gameKey: string,
  isLoading: boolean,
): ReadonlySet<string> {
  const [entering, setEntering] = useState<ReadonlySet<string>>(new Set());
  const trackingRef = useRef<{ gameKey: string; seen: Set<string> } | null>(null);
  const timersRef = useRef(new Set<ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const timers = timersRef.current;
    return () => timers.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    if (isLoading) return;
    if (trackingRef.current?.gameKey !== gameKey) {
      trackingRef.current = { gameKey, seen: new Set() };
      takeNewFoils(territoryCards, trackingRef.current.seen);
      return;
    }
    const fresh = takeNewFoils(territoryCards, trackingRef.current.seen);
    if (fresh.length === 0) return;
    setEntering((prev) => new Set([...prev, ...fresh]));
    const timer = setTimeout(() => {
      timersRef.current.delete(timer);
      setEntering((prev) => new Set([...prev].filter((id) => !fresh.includes(id))));
    }, FOIL_ENTRANCE_SECONDS * 1000 + 200);
    timersRef.current.add(timer);
  }, [territoryCards, gameKey, isLoading]);

  return entering;
}
