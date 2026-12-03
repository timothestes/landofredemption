'use client';

import { useEffect, useState } from 'react';
import { STUCK_HINT_MS } from '@/app/learn/runner/stuckHint';

/**
 * Whether BaboonyTim's hint has come for this visit to a step. It comes once
 * `armed` has held for STUCK_HINT_MS without a break, and stays until
 * `stepKey` changes. Each time `armed` goes false the clock is lost, and it
 * starts again from nothing when it comes back.
 */
export function useStuckHint(stepKey: string, armed: boolean): boolean {
  const [firedFor, setFiredFor] = useState<string | null>(null);
  const fired = firedFor === stepKey;
  useEffect(() => {
    if (!armed || fired) return;
    const timer = setTimeout(() => setFiredFor(stepKey), STUCK_HINT_MS);
    return () => clearTimeout(timer);
  }, [armed, fired, stepKey]);
  return fired;
}
