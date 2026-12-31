'use client';

import { useCallback, useState } from 'react';

// Not the first key, 'play-auto-organize': that one was written as '0' for
// everyone who opened a game while the default was off, so its '0' does not
// mean the player chose off.
const STORAGE_KEY = 'play-auto-organize-choice';

/**
 * Whether my Territory keeps itself in Organize order during online games.
 * Default on. Saved on this device only when the player toggles it from the
 * gear menu (`CardScaleControl`). The server is never told: my own table does
 * the work.
 */
export function useAutoOrganizeSetting() {
  const [enabled, setEnabled] = useState<boolean>(
    () => typeof window === 'undefined' || localStorage.getItem(STORAGE_KEY) !== '0',
  );

  const toggle = useCallback(() => {
    localStorage.setItem(STORAGE_KEY, enabled ? '0' : '1');
    setEnabled(!enabled);
  }, [enabled]);

  return { enabled, toggle };
}
