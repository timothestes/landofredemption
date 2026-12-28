'use client';

import { useEffect, useRef, useState, type MouseEvent } from 'react';
import type { TimGesture } from './baboonyTimMotion';
import type { TimVariant } from './baboonyTimFrames';
import { BANANAS_PER_TAP, CALM_MS, EYES_SHUT_MS, FACE_MS, FIRST_BANANAS, UNTEASED, tap } from './baboonyTimTease';
import { HEAD_FLOOR } from './bananaFall';
import { useBananas } from './useBananas';

/**
 * Taps on BaboonyTim, wherever he is drawn (see baboonyTimTease). A tap pulls
 * a funny face; tap him again and again and bananas rain down on him, and he is
 * angry from the first one that hits him until he is left alone for a few
 * seconds.
 *
 * The caller hands `onTap`, `funnyFace` and `eyesShut` to BaboonyTim, draws him angry while
 * `angry`, and puts `layer` on an empty box laid over his drawing (see
 * useBananas). `variant` is which drawing that is. `lineKey` names what he is
 * saying: see `gestureFor`. `floor` is the ground the bananas land on, where
 * it is not the drawing's own (bananaFall's FLOOR, or HEAD_FLOOR for the head).
 */
export function useTimTease(variant: TimVariant = 'body', lineKey: string | number = '', floor?: number) {
  const teasing = useRef(UNTEASED);
  const [funnyFace, setFunnyFace] = useState(false);
  const [angry, setAngry] = useState(false);
  const [eyesShut, setEyesShut] = useState(false);
  const [move, setMove] = useState<{ gesture?: TimGesture; n: number; over: string | number }>({ n: 0, over: '' });
  const faceTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const eyesTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const calmTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const layer = useRef<HTMLSpanElement | null>(null);
  // The timers and the bananas outlive the render that started them.
  const said = useRef(lineKey);
  said.current = lineKey;

  const play = (gesture: TimGesture) => setMove((m) => ({ gesture, n: m.n + 1, over: said.current }));
  // The first banana to hit him makes him angry. Each one jiggles him.
  const bananas = useBananas(
    layer,
    () => {
      clearTimeout(faceTimer.current);
      setFunnyFace(false);
      setAngry(true);
      play('jiggle');
    },
    () => {
      clearTimeout(eyesTimer.current);
      setEyesShut(true);
      eyesTimer.current = setTimeout(() => setEyesShut(false), EYES_SHUT_MS);
    },
    floor ?? (variant === 'head' ? HEAD_FLOOR : undefined),
  );

  useEffect(
    () => () => {
      clearTimeout(faceTimer.current);
      clearTimeout(eyesTimer.current);
      clearTimeout(calmTimer.current);
    },
    [],
  );

  const onTap = (e: MouseEvent) => {
    const { now, reaction } = tap(teasing.current, performance.now());
    teasing.current = now;
    // Until a banana has hit him, every tap gets a face, even the one that brings them down.
    if (!angry) {
      clearTimeout(faceTimer.current);
      setFunnyFace(true);
      play('raspberry');
      faceTimer.current = setTimeout(() => setFunnyFace(false), FACE_MS);
    }
    if (reaction === 'face') return;
    // The first of them comes down on his head, so they are sure to make him angry.
    const at = { x: e.clientX, y: e.clientY };
    if (reaction === 'bananas') bananas.drop(FIRST_BANANAS, at, true);
    else bananas.drop(BANANAS_PER_TAP, at);
    clearTimeout(calmTimer.current);
    calmTimer.current = setTimeout(() => {
      teasing.current = UNTEASED;
      setAngry(false);
      bananas.clear();
      play('pop');
    }, CALM_MS);
  };

  /**
   * The gesture to give BaboonyTim: the tap's own while he is still on the line
   * he was tapped on, and otherwise `own`, the line's. So a new line moves him
   * as it always does, and a face wearing off does not play the line's again.
   */
  const gestureFor = (own?: TimGesture): { gesture?: TimGesture; gestureKey: string | number } =>
    move.n > 0 && move.over === lineKey
      ? { gesture: move.gesture, gestureKey: `tease-${move.n}` }
      : { gesture: own, gestureKey: lineKey };

  return { layer, angry, funnyFace, eyesShut, teased: angry || funnyFace, onTap, gestureFor };
}
