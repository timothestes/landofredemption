'use client';

import { useEffect, useState } from 'react';

/**
 * Whether BaboonyTim's hint has come for this visit to a step. It comes once
 * `armed` has held for `delayMs` without a break, and stays until `stepKey`
 * changes. Each time `armed` goes false, or `activity` changes (the learner
 * reads another card), the clock is lost and starts again from nothing.
 */
export function useStuckHint(stepKey: string, armed: boolean, delayMs: number, activity: string): boolean {
  const [firedFor, setFiredFor] = useState<string | null>(null);
  const fired = firedFor === stepKey;
  useEffect(() => {
    if (!armed || fired) return;
    const timer = setTimeout(() => setFiredFor(stepKey), delayMs);
    return () => clearTimeout(timer);
  }, [armed, fired, stepKey, delayMs, activity]);
  return fired;
}
