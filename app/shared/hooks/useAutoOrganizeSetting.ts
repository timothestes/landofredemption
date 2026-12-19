'use client';

import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'play-auto-organize';

/**
 * Whether my Territory keeps itself in Organize order during online games.
 * Default off. Remembered on this device; toggled from the gear menu
 * (`CardScaleControl`). The server is never told: my own table does the work.
 */
export function useAutoOrganizeSetting() {
  const [enabled, setEnabled] = useState<boolean>(
    () => typeof window !== 'undefined' && localStorage.getItem(STORAGE_KEY) === '1',
  );

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, enabled ? '1' : '0');
  }, [enabled]);

  const toggle = useCallback(() => setEnabled((prev) => !prev), []);

  return { enabled, toggle };
}
