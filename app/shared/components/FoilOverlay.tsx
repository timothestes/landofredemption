'use client';

import { useEffect, useRef } from 'react';
import { Rect } from 'react-konva';
import type Konva from 'konva';
import KonvaLib from 'konva';

const COLORS = ['255,70,110', '255,190,60', '90,240,150', '70,180,255', '180,110,255'];
// Two rainbow bands across the card, with clear art before, between and after.
const BANDS = [0.08, 0.56].flatMap((start) => [
  start, `rgba(${COLORS[0]},0)`,
  ...COLORS.flatMap((c, i) => [start + 0.06 + i * 0.06, `rgba(${c},0.42)`]),
  start + 0.36, `rgba(${COLORS[4]},0)`,
]);
const EDGE = COLORS.flatMap((c, i) => [i / 4, `rgb(${c})`]);
const GLINT = [
  0, 'rgba(255,255,255,0)', 0.35, 'rgba(255,255,255,0)', 0.5, 'rgba(255,255,255,0.75)', 0.65, 'rgba(255,255,255,0)', 1, 'rgba(255,255,255,0)',
];
const GLINT_SECONDS = 0.9;

/**
 * The foil look on a board card: still rainbow bands and edge, plus a glint that
 * crosses the card when it arrives in a zone or is hovered. Nothing loops,
 * because every animated frame redraws the whole board layer. On a large
 * preview, see FoilSheen.
 */
export function FoilOverlay({ width, height, hovered }: { width: number; height: number; hovered: boolean }) {
  const glintRef = useRef<Konva.Rect | null>(null);

  useEffect(() => {
    const node = glintRef.current;
    if (!node || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Slide the streak from just off the left edge to just off the right one.
    node.setAttrs({ visible: true, fillLinearGradientStartPointX: -width, fillLinearGradientEndPointX: 0 });
    const tween = new KonvaLib.Tween({
      node,
      duration: GLINT_SECONDS,
      easing: KonvaLib.Easings.EaseInOut,
      fillLinearGradientStartPointX: width,
      fillLinearGradientEndPointX: width * 2,
      onFinish: () => node.visible(false),
    });
    tween.play();
    return () => {
      tween.destroy();
      node.visible(false);
    };
  }, [hovered, width]);

  const shared = { width, height, cornerRadius: 4, listening: false, perfectDrawEnabled: false };
  return (
    <>
      <Rect
        {...shared}
        globalCompositeOperation="screen"
        fillLinearGradientStartPoint={{ x: 0, y: 0 }}
        fillLinearGradientEndPoint={{ x: width, y: height * 0.6 }}
        fillLinearGradientColorStops={BANDS}
      />
      <Rect
        {...shared}
        x={0.75}
        y={0.75}
        width={width - 1.5}
        height={height - 1.5}
        strokeWidth={1.5}
        strokeLinearGradientStartPoint={{ x: 0, y: 0 }}
        strokeLinearGradientEndPoint={{ x: width, y: height }}
        strokeLinearGradientColorStops={EDGE}
      />
      <Rect
        ref={glintRef}
        {...shared}
        visible={false}
        globalCompositeOperation="overlay"
        fillLinearGradientStartPointY={0}
        fillLinearGradientEndPointY={height * 0.4}
        fillLinearGradientColorStops={GLINT}
      />
    </>
  );
}
