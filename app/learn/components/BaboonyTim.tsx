'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import BaboonyTimEyes from './BaboonyTimEyes';
import BaboonyTimTongue from './BaboonyTimTongue';
import { eyesFor, pupilOffsets } from './baboonyTimGaze';
import { FACE_MS, FUNNY_FACE, SULK_MS, UNTEASED, tap } from './baboonyTimTease';
import {
  FRAME_SIZE,
  POINTING_FRAME,
  frameSetFor,
  pickFrame,
  preloadBaboonyTim,
  type TimMood,
  type TimVariant,
} from './baboonyTimFrames';
import {
  BREATH,
  GESTURES,
  MOTION_ORIGIN,
  leanMotion,
  mouthTimes,
  planSpeech,
  talkMotion,
  type TimGesture,
  type TimMotion,
} from './baboonyTimMotion';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

export type { TimGesture, TimMood, TimVariant };

/** With no line to follow, the mouth changes this often: about three open-and-shut a second. */
const MOUTH_MS = 150;
const BLINK_MS = 120;
const BLINK_GAP_MIN_MS = 3000;
const BLINK_GAP_MAX_MS = 6000;

export interface BaboonyTimProps {
  /** Default `happy`. */
  mood?: TimMood;
  /** Moves the mouth. It stops closed the moment this goes false. */
  talking?: boolean;
  /**
   * The line he is saying while `talking`. His mouth and his bob follow its
   * words and stop at its commas and full stops (see planSpeech). Left out,
   * the mouth opens and shuts at a fixed rate and he does not bob.
   */
  saying?: string;
  /** Holds his mouth open, as in a laugh, for as long as it is true. */
  mouthOpen?: boolean;
  /**
   * Holds the pointing pose (full body only) and leans him towards the thing:
   * to the viewer's right, or left with `flip`.
   */
  pointing?: boolean;
  /**
   * His pupils turn towards the mouse. Full body, not flipped, and only on the
   * faces whose eyes are measured (see eyesFor).
   */
  followPointer?: boolean;
  /**
   * A tap pulls a funny face instead of the wiggle, and a run of taps makes
   * him sad until he is left alone (see baboonyTimTease). Full body only.
   */
  playful?: boolean;
  /** A one-off move. It plays when he appears, and again whenever this or `gestureKey` changes. */
  gesture?: TimGesture;
  gestureKey?: string | number;
  /** `body` is the sitting figure, `head` is the small avatar. Default `body`. */
  variant?: TimVariant;
  /** Width in CSS pixels; leave it out to size him with `className`. The height follows the frame's shape. */
  size?: number;
  /** Mirrors him, so the pointing arm reaches to the viewer's left instead of right. */
  flip?: boolean;
  className?: string;
  style?: CSSProperties;
}

function play(el: HTMLElement | null, move: TimMotion, options?: KeyframeAnimationOptions) {
  return el?.animate?.(move.keyframes, { duration: move.durationMs, ...options });
}

/**
 * Baboony Tim. His face is animated by swapping drawn frames: the mouth while
 * he talks, a blink every few seconds. His body is moved by transforms on the
 * three boxes around the drawing, one job each: one-off gestures, the bob of a
 * line (or the lean of a point), and breathing. With reduced motion he holds
 * one frame and does not move.
 */
export default function BaboonyTim({
  mood = 'happy',
  talking = false,
  saying,
  mouthOpen: holdMouthOpen = false,
  pointing = false,
  followPointer = false,
  playful = false,
  gesture,
  gestureKey,
  variant = 'body',
  size,
  flip = false,
  className,
  style,
}: BaboonyTimProps) {
  const moving = !usePrefersReducedMotion();
  const holdPointing = pointing && variant === 'body';
  // The pointing pose is one drawing: no mouth to move, no eyes to shut.
  const animate = moving && !holdPointing;
  const speaking = talking && animate;
  const plan = useMemo(() => (saying ? planSpeech(saying) : null), [saying]);

  const [mouthOpen, setMouthOpen] = useState(false);
  const [eyesClosed, setEyesClosed] = useState(false);
  const gestureRef = useRef<HTMLSpanElement | null>(null);
  const poseRef = useRef<HTMLSpanElement | null>(null);
  const breathRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    void preloadBaboonyTim([variant]);
  }, [variant]);

  useEffect(() => {
    if (!speaking) return;
    setMouthOpen(true);
    if (!plan) {
      const id = setInterval(() => setMouthOpen((open) => !open), MOUTH_MS);
      return () => clearInterval(id);
    }
    const timers = mouthTimes(plan).map(({ atMs, open }) => setTimeout(() => setMouthOpen(open), atMs));
    return () => timers.forEach(clearTimeout);
  }, [speaking, plan]);

  useEffect(() => {
    if (!animate) return;
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      const gap = BLINK_GAP_MIN_MS + Math.random() * (BLINK_GAP_MAX_MS - BLINK_GAP_MIN_MS);
      timer = setTimeout(() => {
        setEyesClosed(true);
        timer = setTimeout(() => {
          setEyesClosed(false);
          wait();
        }, BLINK_MS);
      }, gap);
    };
    wait();
    return () => {
      clearTimeout(timer);
      setEyesClosed(false);
    };
  }, [animate]);

  // He breathes for as long as he is on screen.
  useEffect(() => {
    if (!moving) return;
    const breath = play(breathRef.current, BREATH, { iterations: Infinity });
    return () => breath?.cancel();
  }, [moving]);

  // Talking, he bobs to the line. Pointing, he leans towards the thing and stays there.
  useEffect(() => {
    if (!moving) return;
    const move =
      speaking && plan
        ? play(poseRef.current, talkMotion(plan, variant))
        : pointing
          ? play(poseRef.current, leanMotion(variant, flip ? -1 : 1), { fill: 'forwards' })
          : undefined;
    return () => move?.cancel();
  }, [moving, speaking, plan, pointing, flip, variant]);

  useEffect(() => {
    if (!moving || !gesture) return;
    const move = play(gestureRef.current, GESTURES[gesture]);
    return () => move?.cancel();
  }, [moving, gesture, gestureKey]);

  const teasing = useRef(UNTEASED);
  const [pullingFace, setPullingFace] = useState(false);
  const [sulking, setSulking] = useState(false);
  const faceTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const sulkTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(
    () => () => {
      clearTimeout(faceTimer.current);
      clearTimeout(sulkTimer.current);
    },
    [],
  );

  // A tap on him gets a wiggle, or with `playful` a face. He is not a control: it does nothing else.
  const onTap = () => {
    const el = gestureRef.current;
    if (!playful || variant !== 'body') {
      play(el, GESTURES.wiggle);
      return;
    }
    const { now, reaction } = tap(teasing.current, performance.now());
    teasing.current = now;
    clearTimeout(faceTimer.current);
    if (reaction === 'face') {
      setPullingFace(true);
      play(el, GESTURES.raspberry);
      faceTimer.current = setTimeout(() => setPullingFace(false), FACE_MS);
      return;
    }
    setPullingFace(false);
    setSulking(true);
    play(el, reaction === 'sad' ? GESTURES.sigh : GESTURES.oops);
    clearTimeout(sulkTimer.current);
    sulkTimer.current = setTimeout(() => {
      teasing.current = UNTEASED;
      setSulking(false);
      play(gestureRef.current, GESTURES.pop);
    }, SULK_MS);
  };

  const follows = followPointer && moving && variant === 'body' && !flip;
  // Until a mouse has moved he looks as he is drawn: a phone never changes him.
  const [watching, setWatching] = useState(false);

  useEffect(() => {
    if (!follows) return;
    const look = (e: PointerEvent) => {
      const el = gestureRef.current;
      if (!el || e.pointerType !== 'mouse') return;
      pupilOffsets(e.clientX, e.clientY, el.getBoundingClientRect()).forEach(({ x, y }, i) =>
        el.style.setProperty(`--tim-gaze-${i}`, `translate(${x}px, ${y}px)`),
      );
      setWatching(true);
    };
    window.addEventListener('pointermove', look);
    return () => window.removeEventListener('pointermove', look);
  }, [follows]);

  const funny = pullingFace && !holdPointing;
  const src = holdPointing
    ? POINTING_FRAME
    : funny
      ? FUNNY_FACE
      : pickFrame(frameSetFor(variant, sulking ? 'sad' : mood), {
        talking: speaking || (holdMouthOpen && animate),
        mouthOpen: (speaking && mouthOpen) || (holdMouthOpen && animate),
        eyesClosed: animate && eyesClosed,
      });

  const eyes = follows && watching ? eyesFor(src) : null;

  const frame = FRAME_SIZE[variant];
  const box: CSSProperties = { display: 'block', transformOrigin: MOTION_ORIGIN[variant] };

  return (
    <span
      ref={gestureRef}
      className={className}
      onClick={moving ? onTap : undefined}
      style={{
        ...box,
        // No size given: the width comes from className, or the file's own size.
        width: size,
        maxWidth: size === undefined ? frame.width : undefined,
        flexShrink: 0,
        ...style,
      }}
    >
      <span ref={poseRef} style={box}>
        <span ref={breathRef} style={{ ...box, position: 'relative' }}>
          {/* A plain img: the frames are already sized, and an optimizer URL would
              not match what preloadBaboonyTim loaded. */}
          <img
            src={src}
            alt=""
            aria-hidden
            draggable={false}
            decoding="sync"
            width={frame.width}
            height={frame.height}
            style={{
              display: 'block',
              width: '100%',
              height: 'auto',
              aspectRatio: `${frame.width} / ${frame.height}`,
              userSelect: 'none',
              transform: flip ? 'scaleX(-1)' : undefined,
            }}
          />
          {eyes && <BaboonyTimEyes eyes={eyes} />}
          {funny && <BaboonyTimTongue />}
        </span>
      </span>
    </span>
  );
}
