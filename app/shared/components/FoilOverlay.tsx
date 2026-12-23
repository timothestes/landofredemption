'use client';

import { useEffect, useRef } from 'react';
import { Rect } from 'react-konva';
import type Konva from 'konva';
import KonvaLib from 'konva';

const COLORS = ['255,70,110', '255,190,60', '90,240,150', '70,180,255', '180,110,255'];
// Two rainbow bands across the card. They start past the brigade icon, whose color matters.
const BANDS = [0.26, 0.64].flatMap((start) => [
  start, `rgba(${COLORS[0]},0)`,
  ...COLORS.flatMap((c, i) => [start + 0.05 + i * 0.05, `rgba(${c},0.36)`]),
  start + 0.3, `rgba(${COLORS[4]},0)`,
]);

export const FOIL_ENTRANCE_SECONDS = 1.6;

/**
 * The foil look on a board card: rainbow bands that stay still. While
 * `entering`, the bands brighten once and settle back. No border: a card's edge is
 * where the board shows selection and other states. On a large preview, see FoilSheen.
 */
export function FoilOverlay({ width, height, entering }: { width: number; height: number; entering?: boolean }) {
  const glowRef = useRef<Konva.Rect | null>(null);

  useEffect(() => {
    const node = glowRef.current;
    if (!node || !entering || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // A second copy of the bands fades in over the first, then out.
    node.setAttrs({ visible: true, opacity: 0 });
    const glow = new KonvaLib.Animation((frame) => {
      const t = Math.min((frame?.time ?? 0) / (FOIL_ENTRANCE_SECONDS * 1000), 1);
      node.opacity(0.5 * Math.sin(Math.PI * Math.sqrt(t)) ** 2);
      if (t === 1) glow.stop();
    }, node.getLayer());
    glow.start();
    return () => {
      glow.stop();
      node.visible(false);
    };
  }, [entering]);

  const bands = {
    width,
    height,
    cornerRadius: 4,
    listening: false,
    perfectDrawEnabled: false,
    globalCompositeOperation: 'hard-light' as const, // screen vanishes on pale art
    fillLinearGradientStartPoint: { x: 0, y: 0 },
    fillLinearGradientEndPoint: { x: width, y: height * 0.6 },
    fillLinearGradientColorStops: BANDS,
  };
  return (
    <>
      <Rect {...bands} />
      <Rect ref={glowRef} {...bands} visible={false} />
    </>
  );
}
