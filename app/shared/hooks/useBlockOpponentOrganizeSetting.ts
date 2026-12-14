'use client';

import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'play-block-opponent-organize';

/**
 * Whether the opponent is stopped from using Organize on my Territory. Default
 * off. Remembered on this device and sent to each game I sit in; toggled from
 * the gear menu (`CardScaleControl`).
 *
 * `playerId` is my seat in the current game, or undefined when there is nothing
 * to tell the server (spectating, lessons, still loading). The server value is
 * deliberately not watched: two tabs that disagreed would overwrite each other
 * forever.
 */
export function useBlockOpponentOrganizeSetting(
  playerId: bigint | undefined,
  setPlayerOption: (optionName: string, value: string) => void,
) {
  const [blocked, setBlocked] = useState<boolean>(
    () => typeof window !== 'undefined' && localStorage.getItem(STORAGE_KEY) === '1',
  );

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, blocked ? '1' : '0');
    if (playerId !== undefined) setPlayerOption('blockOpponentOrganize', String(blocked));
  }, [blocked, playerId, setPlayerOption]);

  const toggle = useCallback(() => setBlocked((prev) => !prev), []);

  return { blocked, toggle };
}
