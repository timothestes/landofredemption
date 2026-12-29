'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { CHRISTMAS } from '@/lib/christmas';
import BaboonyTimEyes from './BaboonyTimEyes';
import BaboonyTimHands from './BaboonyTimHands';
import BaboonyTimSantaHat from './BaboonyTimSantaHat';
import BaboonyTimSnow, { BaboonyTimSnowCoat, HEAD_ONLY, inSnowBody } from './BaboonyTimSnow';
import BaboonyTimTongue from './BaboonyTimTongue';
import type { TimCover } from './baboonyTimCover';
import { eyesFor, pupilOffsets } from './baboonyTimGaze';
import { FUNNY_FACE, HEAD_FUNNY_FACE } from './baboonyTimTease';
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

export type { TimCover, TimGesture, TimMood, TimVariant };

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
   * Holds the pointing pose and leans him towards the thing: to the viewer's
   * right, or left with `flip`. Full body only: the head takes no notice.
   */
  pointing?: boolean;
  /**
   * His pupils turn towards the mouse. Full body, not flipped, and only on the
   * faces whose eyes are measured (see eyesFor).
   */
  followPointer?: boolean;
  /**
   * Where his pupils sit, in drawing units from where they are drawn (as
   * gazeOffset gives them). Given, they glide there and take no notice of the
   * mouse: for looking at something that is not the pointer. Pass null while
   * he has nothing to look at: his pupils then go back to where they are
   * drawn, and glide after the mouse if he follows it. Full body only, as
   * followPointer is.
   */
  gaze?: { x: number; y: number } | null;
  /**
   * His hands over his eyes, or with two fingers parted to peek: for a view
   * of the full body that stops at his chest (see baboonyTimCover). Pass null
   * for hands that are down but ready to come up; left out, he has no hands
   * to bring up.
   */
  cover?: TimCover | null;
  /** Holds a funny face, eyes screwed shut and tongue out (see FUNNY_FACE). */
  funnyFace?: boolean;
  /** Holds his eyes shut, whatever his face. */
  eyesShut?: boolean;
  /** How many snowballs have hit him: snow piles up on him, until he is a snowman (see BaboonyTimSnow). */
  snow?: number;
  /** Called on a tap in place of the wiggle. Not with reduced motion, where a tap does nothing. */
  onTap?: (e: MouseEvent) => void;
  /** A one-off move. It plays when he appears, and again whenever this or `gestureKey` changes. */
  gesture?: TimGesture;
  gestureKey?: string | number;
  /** `body` is the sitting figure, `head` is the small avatar. Default `body`. */
  variant?: TimVariant;
  /**
   * The faces to load up front, for a page that shows few of them. Any other
   * face still shows, once its file has come. Left out, every face is loaded.
   */
  preloadMoods?: TimMood[];
  /** Width in CSS pixels; leave it out to size him with `className`. The height follows the frame's shape. */
  size?: number;
  /** Mirrors him, so the pointing arm reaches to the viewer's left instead of right. Full body only. */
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
  gaze,
  cover,
  funnyFace = false,
  eyesShut = false,
  snow = 0,
  onTap,
  gesture,
  gestureKey,
  variant = 'body',
  preloadMoods,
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

  const preloadKey = preloadMoods?.join(' ');
  useEffect(() => {
    void preloadBaboonyTim([variant], preloadKey === undefined ? undefined : (preloadKey.split(' ').filter(Boolean) as TimMood[]));
  }, [variant, preloadKey]);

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
  // The head has no arm to point with: a held lean only makes it look lopsided.
  useEffect(() => {
    if (!moving) return;
    const move =
      speaking && plan
        ? play(poseRef.current, talkMotion(plan, variant))
        : holdPointing
          ? play(poseRef.current, leanMotion(variant, flip ? -1 : 1), { fill: 'forwards' })
          : undefined;
    return () => move?.cancel();
  }, [moving, speaking, plan, holdPointing, flip, variant]);

  useEffect(() => {
    if (!moving || !gesture) return;
    const move = play(gestureRef.current, GESTURES[gesture]);
    return () => move?.cancel();
  }, [moving, gesture, gestureKey]);

  const looking = gaze != null;
  const follows = (followPointer || looking) && moving && variant === 'body' && !flip;
  // Until a mouse has moved he looks as he is drawn: a phone never changes him.
  const [watching, setWatching] = useState(false);

  useEffect(() => {
    if (!follows || looking) return;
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
  }, [follows, looking]);

  const gazeX = gaze?.x;
  const gazeY = gaze?.y;
  useEffect(() => {
    const el = gestureRef.current;
    if (!follows || gazeX === undefined || gazeY === undefined || !el) return;
    for (const i of [0, 1]) el.style.setProperty(`--tim-gaze-${i}`, `translate(${gazeX}px, ${gazeY}px)`);
  }, [follows, gazeX, gazeY]);

  // Done looking, his eyes do not stay on the last place: back to where they are drawn, until the mouse moves.
  useEffect(() => {
    const el = gestureRef.current;
    if (!looking || !el) return;
    return () => {
      for (const i of [0, 1]) el.style.setProperty(`--tim-gaze-${i}`, 'translate(0px, 0px)');
    };
  }, [looking]);

  const funny = funnyFace && !holdPointing;
  const src = holdPointing
    ? POINTING_FRAME
    : funny
      ? variant === 'head' ? HEAD_FUNNY_FACE : FUNNY_FACE
      : pickFrame(frameSetFor(variant, mood), {
        talking: speaking || (holdMouthOpen && animate),
        mouthOpen: (speaking && mouthOpen) || (holdMouthOpen && animate),
        eyesClosed: animate && (eyesClosed || eyesShut),
      });

  const eyes = follows && (watching || looking) ? eyesFor(src) : null;

  const frame = FRAME_SIZE[variant];
  const box: CSSProperties = { display: 'block', transformOrigin: MOTION_ORIGIN[variant] };
  const drawing: CSSProperties = {
    display: 'block',
    width: '100%',
    height: 'auto',
    aspectRatio: `${frame.width} / ${frame.height}`,
    userSelect: 'none',
    // His tuft leans one way: mirrored with no arm to explain it, the head just looks wrong.
    transform: flip && variant === 'body' ? 'scaleX(-1)' : undefined,
  };

  return (
    <span
      ref={gestureRef}
      className={className}
      // A tap on him gets a wiggle, unless `onTap` says otherwise. He is not a control: it does nothing else.
      onClick={moving ? (onTap ?? (() => play(gestureRef.current, GESTURES.wiggle))) : undefined}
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
            style={CHRISTMAS && variant === 'body' && inSnowBody(snow) ? { ...drawing, clipPath: HEAD_ONLY } : drawing}
          />
          {CHRISTMAS && <BaboonyTimSnowCoat hits={snow} src={src} variant={variant} style={drawing} />}
          {eyes && <BaboonyTimEyes eyes={eyes} eased={gaze !== undefined} />}
          {funny && <BaboonyTimTongue variant={variant} />}
          {CHRISTMAS && <BaboonyTimSnow hits={snow} variant={variant} flip={flip && variant === 'body'} />}
          {CHRISTMAS && (
            <BaboonyTimSantaHat
              variant={variant}
              leaning={mood === 'question' && !holdPointing && !funny}
              flip={flip && variant === 'body'}
            />
          )}
          {cover !== undefined && variant === 'body' && <BaboonyTimHands cover={cover} eased={moving} />}
        </span>
      </span>
    </span>
  );
}
