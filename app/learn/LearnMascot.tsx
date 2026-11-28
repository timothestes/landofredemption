'use client';

import { useEffect, useRef, useState } from 'react';
import BaboonyTim from './components/BaboonyTim';

/**
 * BaboonyTim on the /learn page, taking notice of the visitor. His eyes follow
 * the mouse. With the pointer on him he opens his mouth and wiggles; with it on one of the lesson
 * buttons beside him he points at it; and when a button is chosen he hops,
 * mouth open, while the lesson's table loads. A tap on him wiggles him, as
 * everywhere else.
 *
 * He finds the buttons himself: any button in the block of the page he sits
 * in (his parent element). The buttons need to know nothing about him.
 */
export default function LearnMascot({ className }: { className?: string }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [onHim, setOnHim] = useState(false);
  const [onButton, setOnButton] = useState(false);
  /** How many times a lesson button has been chosen. */
  const [chosen, setChosen] = useState(0);

  useEffect(() => {
    const block = ref.current?.parentElement;
    if (!block) return;
    const liveButton = (e: Event) => {
      const button = e.target instanceof Element ? e.target.closest('button') : null;
      return button && !button.disabled ? button : null;
    };
    // A finger has no "over": only a mouse makes him point.
    const over = (e: PointerEvent) => setOnButton(e.pointerType === 'mouse' && liveButton(e) !== null);
    const away = () => setOnButton(false);
    const click = (e: MouseEvent) => {
      if (liveButton(e)) setChosen((n) => n + 1);
    };
    block.addEventListener('pointerover', over);
    block.addEventListener('pointerleave', away);
    // Capture: the button disables itself as it is chosen, before a bubbling listener would see it.
    block.addEventListener('click', click, true);
    return () => {
      block.removeEventListener('pointerover', over);
      block.removeEventListener('pointerleave', away);
      block.removeEventListener('click', click, true);
    };
  }, []);

  const starting = chosen > 0;
  return (
    <span
      ref={ref}
      data-learn-mascot={starting ? 'starting' : onButton ? 'pointing' : onHim ? 'greeting' : 'idle'}
      className={`block ${className ?? ''}`}
      onPointerEnter={(e) => setOnHim(e.pointerType === 'mouse')}
      onPointerLeave={() => setOnHim(false)}
    >
      <BaboonyTim
        className="w-full"
        followPointer
        mouthOpen={onHim || starting}
        pointing={onButton && !onHim && !starting}
        gesture={starting ? 'cheer' : onHim ? 'wiggle' : undefined}
        gestureKey={starting ? `chosen-${chosen}` : 'greeting'}
      />
    </span>
  );
}
