'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import {
  FRAME_SIZE,
  POINTING_FRAME,
  frameSetFor,
  pickFrame,
  preloadBaboonyTim,
  type TimMood,
  type TimVariant,
} from './baboonyTimFrames';
import { usePrefersReducedMotion } from './usePrefersReducedMotion';

export type { TimMood, TimVariant };

/** The mouth changes this often while he talks: about three open-and-shut a second. */
const MOUTH_MS = 150;
const BLINK_MS = 120;
const BLINK_GAP_MIN_MS = 3000;
const BLINK_GAP_MAX_MS = 6000;

export interface BaboonyTimProps {
  /** Ignored by the standing pose, which has one face. Default `excited`. */
  mood?: TimMood;
  /** Moves the mouth. It stops closed the moment this goes false. */
  talking?: boolean;
  /** Holds the pointing pose. Full body only; the head and standing poses ignore it. */
  pointing?: boolean;
  /** `body` sits, `head` is the small avatar, `standing` is the full figure. Default `body`. */
  variant?: TimVariant;
  /** Width in CSS pixels; leave it out to size him with `className`. The height follows the frame's shape. */
  size?: number;
  /** Mirrors him, so the pointing arm reaches to the viewer's left instead of right. */
  flip?: boolean;
  className?: string;
  style?: CSSProperties;
}

/**
 * Baboony Tim, animated by swapping frames: the mouth while he talks, a blink
 * every few seconds. A change of mood is a hard cut. With reduced motion he
 * holds one frame.
 */
export default function BaboonyTim({
  mood = 'excited',
  talking = false,
  pointing = false,
  variant = 'body',
  size,
  flip = false,
  className,
  style,
}: BaboonyTimProps) {
  const reducedMotion = usePrefersReducedMotion();
  const holdPointing = pointing && variant === 'body';
  const animate = !reducedMotion && !holdPointing;
  const speaking = talking && animate;

  const [mouthOpen, setMouthOpen] = useState(false);
  const [eyesClosed, setEyesClosed] = useState(false);

  useEffect(() => {
    void preloadBaboonyTim([variant]);
  }, [variant]);

  useEffect(() => {
    if (!speaking) return;
    setMouthOpen(true);
    const id = setInterval(() => setMouthOpen((open) => !open), MOUTH_MS);
    return () => clearInterval(id);
  }, [speaking]);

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

  const src = holdPointing
    ? POINTING_FRAME
    : pickFrame(frameSetFor(variant, mood), {
        talking: speaking,
        mouthOpen: speaking && mouthOpen,
        eyesClosed: animate && eyesClosed,
      });

  const frame = FRAME_SIZE[variant];

  return (
    // A plain img: the frames are already sized, and an optimizer URL would not
    // match what preloadBaboonyTim loaded.
    <img
      src={src}
      alt=""
      aria-hidden
      draggable={false}
      decoding="sync"
      width={frame.width}
      height={frame.height}
      className={className}
      style={{
        display: 'block',
        // No size given: the width comes from className, or the file's own size.
        width: size,
        height: 'auto',
        aspectRatio: `${frame.width} / ${frame.height}`,
        flexShrink: 0,
        userSelect: 'none',
        transform: flip ? 'scaleX(-1)' : undefined,
        ...style,
      }}
    />
  );
}
