'use client';

import { useEffect, useRef, useState } from 'react';
import BaboonyTim, { type TimGesture } from './components/BaboonyTim';
import { BANANAS_PER_TAP, CALM_MS, FACE_MS, FIRST_BANANAS, UNTEASED, tap } from './components/baboonyTimTease';
import { useBananas } from './components/useBananas';

/**
 * BaboonyTim on the /learn page, taking notice of the visitor. His eyes follow
 * the mouse, and with it between his eyes he goes cross-eyed. With the pointer
 * on one of the lesson buttons beside him he points at it, and when a button
 * is chosen he hops, mouth open, while the lesson's table loads. A tap on him
 * pulls a funny face; tap him again and again and bananas rain down on him,
 * and he is angry from the first one that hits him until he is left alone for
 * a few seconds.
 *
 * He finds the buttons himself: any button in the block of the page he sits
 * in (his parent element). The buttons need to know nothing about him.
 */
export default function LearnMascot({ className }: { className?: string }) {
  const ref = useRef<HTMLSpanElement | null>(null);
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

  // Taps on him (see baboonyTimTease).
  const teasing = useRef(UNTEASED);
  const [pullingFace, setPullingFace] = useState(false);
  const [angry, setAngry] = useState(false);
  const [move, setMove] = useState<{ gesture?: TimGesture; n: number }>({ n: 0 });
  const faceTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const calmTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const layer = useRef<HTMLSpanElement | null>(null);
  const play = (gesture: TimGesture) => setMove((m) => ({ gesture, n: m.n + 1 }));
  // The first banana to hit him makes him angry. Each one jiggles him.
  const bananas = useBananas(layer, () => {
    clearTimeout(faceTimer.current);
    setPullingFace(false);
    setAngry(true);
    play('jiggle');
  });

  useEffect(
    () => () => {
      clearTimeout(faceTimer.current);
      clearTimeout(calmTimer.current);
    },
    [],
  );

  const onTap = () => {
    const { now, reaction } = tap(teasing.current, performance.now());
    teasing.current = now;
    // Until a banana has hit him, every tap gets a face, even the one that brings them down.
    if (!angry) {
      clearTimeout(faceTimer.current);
      setPullingFace(true);
      play('raspberry');
      faceTimer.current = setTimeout(() => setPullingFace(false), FACE_MS);
    }
    if (reaction === 'face') return;
    // The first of them comes down on his head, so they are sure to make him angry.
    if (reaction === 'bananas') bananas.drop(FIRST_BANANAS, true);
    else bananas.drop(BANANAS_PER_TAP);
    clearTimeout(calmTimer.current);
    calmTimer.current = setTimeout(() => {
      teasing.current = UNTEASED;
      setAngry(false);
      bananas.clear();
      play('pop');
    }, CALM_MS);
  };

  const starting = chosen > 0;
  return (
    <span
      ref={ref}
      data-learn-mascot={starting ? 'starting' : onButton ? 'pointing' : 'idle'}
      // touch-manipulation: tapping him fast must not zoom the page on a phone.
      className={`relative block touch-manipulation ${className ?? ''}`}
    >
      <BaboonyTim
        className="w-full"
        followPointer
        mood={angry ? 'angry' : 'happy'}
        funnyFace={pullingFace}
        onTap={onTap}
        mouthOpen={starting}
        pointing={onButton && !starting}
        gesture={starting ? 'cheer' : move.gesture}
        gestureKey={starting ? `chosen-${chosen}` : `tease-${move.n}`}
      />
      {/* The bananas fall in here: useBananas fills it. */}
      <span ref={layer} aria-hidden className="pointer-events-none absolute inset-0" />
    </span>
  );
}
