'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Group } from 'react-konva';
import Konva from 'konva';

/** As long as the highlight of a card under the mouse takes (HOVER_DURATION). */
const SECONDS = 0.25;

/**
 * Shows and hides its children on the canvas with a quick fade. Turned round
 * half-way, it goes back from where it is. What is shown from the start is just
 * there.
 */
export function FadeGroup({ shown, children }: { shown: boolean; children: ReactNode }) {
  const [present, setPresent] = useState(shown);
  if (shown && !present) setPresent(true);
  const group = useRef<Konva.Group>(null);
  const first = useRef(shown);

  useEffect(() => {
    const node = group.current;
    if (!node) return;
    if (first.current) {
      first.current = false;
      node.opacity(1);
      return;
    }
    const to = shown ? 1 : 0;
    const tween = new Konva.Tween({
      node,
      opacity: to,
      duration: Math.max(0.01, SECONDS * Math.abs(to - node.opacity())),
      easing: Konva.Easings.EaseOut,
      onFinish: () => { if (!shown) setPresent(false); },
    });
    tween.play();
    return () => { tween.destroy(); };
  }, [shown]);

  // react-konva sets a prop only when it changes, so it leaves the opacity to the tween.
  return present ? <Group ref={group} opacity={0} listening={false}>{children}</Group> : null;
}
