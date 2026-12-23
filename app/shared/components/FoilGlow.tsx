'use client';

import { useEffect, useRef } from 'react';
import { Rect } from 'react-konva';
import type Konva from 'konva';
import KonvaLib from 'konva';

export const FOIL_ENTRANCE_SECONDS = 1.6;

/**
 * A foil catching the light once, as it first enters a territory: the patch of light
 * already in its picture (lib/cards/foilLook.ts) brightens and settles back. Mount it
 * only for that moment. The blend is redrawn with every frame of the board.
 */
export function FoilGlow({ width, height }: { width: number; height: number }) {
  const ref = useRef<Konva.Rect | null>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const glow = new KonvaLib.Animation((frame) => {
      const t = Math.min((frame?.time ?? 0) / (FOIL_ENTRANCE_SECONDS * 1000), 1);
      node.opacity(Math.sin(Math.PI * Math.sqrt(t)) ** 2);
      if (t === 1) glow.stop();
    }, node.getLayer());
    glow.start();
    return () => {
      glow.stop();
    };
  }, []);

  return (
    <Rect
      ref={ref}
      width={width}
      height={height}
      cornerRadius={4}
      opacity={0}
      listening={false}
      perfectDrawEnabled={false}
      globalCompositeOperation="color-dodge"
      fillLinearGradientStartPoint={{ x: 0, y: 0 }}
      fillLinearGradientEndPoint={{ x: width, y: height * 0.57 }}
      fillLinearGradientColorStops={[0.1, 'rgb(0,0,0)', 0.42, 'rgb(105,110,125)', 0.74, 'rgb(0,0,0)']}
    />
  );
}
