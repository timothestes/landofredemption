'use client';

import { useEffect, useMemo, useRef } from 'react';
import { Group, Rect, Shape, Text } from 'react-konva';
import type Konva from 'konva';
import KonvaLib from 'konva';
import { noteStampLayout, NEGATED_STAMP_TRACKING_EM, type NoteStampWord, type Prevention } from '../utils/negatedStamp';

// The word stamped across a card ("NEGATED", "PREVENTED"), drawn around its own
// middle. GameCardNode places and tilts it.

const PLATE_FILL = 'rgba(24, 8, 6, 0.9)';
const PLATE_STROKE = '#e8a090';
const LETTERS = '#ffd9cf';

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

interface StampProps {
  cardWidth: number;
  word: NoteStampWord | Prevention;
  fontFamily: string;
}

export function StampPlate({ cardWidth, word, fontFamily }: StampProps) {
  const plate = noteStampLayout(cardWidth, word);
  const tracking = plate.fontSize * NEGATED_STAMP_TRACKING_EM;
  return (
    <>
      <Rect
        x={-plate.width / 2}
        y={-plate.height / 2}
        width={plate.width}
        height={plate.height}
        cornerRadius={3}
        fill={PLATE_FILL}
        stroke={PLATE_STROKE}
        strokeWidth={1.5}
        dash={word.endsWith('?') ? [4, 3] : undefined}
        perfectDrawEnabled={false}
      />
      <Text
        // Konva puts the letter-spacing after every letter, the last
        // one included; half of it back keeps the word centred.
        x={-plate.width / 2 + tracking / 2}
        y={-plate.height / 2}
        width={plate.width}
        height={plate.height}
        text={word}
        fontSize={plate.fontSize}
        fontFamily={fontFamily}
        fontStyle="800"
        letterSpacing={tracking}
        fill={LETTERS}
        align="center"
        verticalAlign="middle"
        wrap="none"
        perfectDrawEnabled={false}
      />
    </>
  );
}

/** The card slides into place first; then the stamp comes down on it. */
const LAND_DELAY_MS = 300;
const LAND_MS = 200;

/** How far the stamp has come down at `ms`: its size and how solid it is. */
function landing(ms: number): { scale: number; opacity: number } {
  const p = Math.min(1, Math.max(0, (ms - LAND_DELAY_MS) / LAND_MS));
  return { scale: 1 + 0.8 * (1 - p) ** 2, opacity: p };
}

/** A stamp that comes down on the card when `lands` is set as it appears. */
export function LandingStamp({ lands, ...stamp }: StampProps & { lands: boolean }) {
  const ref = useRef<Konva.Group>(null);
  const landsRef = useRef(lands);
  useEffect(() => {
    const node = ref.current;
    if (!node || !landsRef.current || prefersReducedMotion()) return;
    const place = (ms: number) => {
      const { scale, opacity } = landing(ms);
      node.scale({ x: scale, y: scale });
      node.opacity(opacity);
    };
    place(0);
    const anim = new KonvaLib.Animation((frame) => {
      const ms = frame?.time ?? 0;
      place(ms);
      if (ms >= LAND_DELAY_MS + LAND_MS) anim.stop();
    }, node.getLayer());
    anim.start();
    return () => {
      anim.stop();
      place(Infinity);
    };
  }, []);
  return (
    <Group ref={ref}>
      <StampPlate {...stamp} />
    </Group>
  );
}

const CRACK_AT_MS = 900;
const FALL_AT_MS = 1150;
const FALL_MS = 950;
/** How long a crumbling stamp is on the card, start to finish. */
export const CRUMBLE_MS = FALL_AT_MS + FALL_MS;

const COLUMNS = 8;
const ROWS = 3;

interface Shard {
  /** Corners and middle, as fractions of the plate, from its middle. */
  corners: [number, number][];
  middle: [number, number];
  drift: number;
  spin: number;
  delay: number;
}

/** The plate broken into triangles, the same way every time. */
const SHARDS: Shard[] = (() => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const point = Array.from({ length: ROWS + 1 }, (_, r) =>
    Array.from({ length: COLUMNS + 1 }, (_, c): [number, number] => [
      (c + (c === 0 || c === COLUMNS ? 0 : (random() - 0.5) * 0.7)) / COLUMNS - 0.5,
      (r + (r === 0 || r === ROWS ? 0 : (random() - 0.5) * 0.7)) / ROWS - 0.5,
    ]));
  const shards: Shard[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLUMNS; c++) {
      const [a, b, d, e] = [point[r][c], point[r][c + 1], point[r + 1][c + 1], point[r + 1][c]];
      for (const corners of random() < 0.5 ? [[a, b, d], [a, d, e]] : [[a, b, e], [b, d, e]]) {
        const middle: [number, number] = [
          (corners[0][0] + corners[1][0] + corners[2][0]) / 3,
          (corners[0][1] + corners[1][1] + corners[2][1]) / 3,
        ];
        shards.push({
          corners,
          middle,
          drift: middle[0] * 1.2 + (random() - 0.5) * 0.5,
          spin: (random() - 0.5) * 7,
          // The bottom row goes first, so the plate gives way from below.
          delay: (0.5 - middle[1]) * 0.22 + random() * 0.12,
        });
      }
    }
  }
  return shards;
})();

/** The stamp comes down on a card that cannot be prevented or negated, cracks, and falls to pieces. */
export function CrumblingStamp({ cardWidth, word, fontFamily }: StampProps) {
  const plate = useMemo(() => noteStampLayout(cardWidth, word), [cardWidth, word]);
  const shapeRef = useRef<Konva.Shape>(null);
  const msRef = useRef(0);

  // The whole plate as a picture, which the pieces are cut out of.
  const picture = useMemo(() => {
    const px = 3;
    const pad = 2;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil((plate.width + pad * 2) * px);
    canvas.height = Math.ceil((plate.height + pad * 2) * px);
    const g = canvas.getContext('2d')!;
    g.scale(px, px);
    g.translate(pad, pad);
    g.beginPath();
    g.roundRect(0, 0, plate.width, plate.height, 3);
    g.fillStyle = PLATE_FILL;
    g.fill();
    g.strokeStyle = PLATE_STROKE;
    g.lineWidth = 1.5;
    g.stroke();
    const tracking = plate.fontSize * NEGATED_STAMP_TRACKING_EM;
    g.font = `800 ${plate.fontSize}px ${fontFamily}`;
    g.letterSpacing = `${tracking}px`;
    g.fillStyle = LETTERS;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(word, plate.width / 2 + tracking / 2, plate.height / 2);
    return { canvas, x: -plate.width / 2 - pad, y: -plate.height / 2 - pad, width: plate.width + pad * 2, height: plate.height + pad * 2 };
  }, [plate, word, fontFamily]);

  useEffect(() => {
    const layer = shapeRef.current?.getLayer();
    if (!layer) return;
    const anim = new KonvaLib.Animation((frame) => {
      msRef.current = frame?.time ?? 0;
      if (msRef.current >= CRUMBLE_MS) anim.stop();
    }, layer);
    anim.start();
    return () => { anim.stop(); };
  }, []);

  return (
    <Shape
      ref={shapeRef}
      listening={false}
      perfectDrawEnabled={false}
      sceneFunc={(context) => {
        const ctx = context._context;
        const ms = msRef.current;
        const { width, height } = plate;
        const drawPlate = () => ctx.drawImage(picture.canvas, picture.x, picture.y, picture.width, picture.height);
        if (ms >= CRUMBLE_MS) return;
        ctx.save();
        const still = prefersReducedMotion();
        if (still) {
          ctx.globalAlpha *= 1 - Math.max(0, (ms - FALL_AT_MS) / FALL_MS);
          drawPlate();
        } else if (ms < FALL_AT_MS) {
          const { scale, opacity } = landing(ms);
          ctx.globalAlpha *= opacity;
          ctx.scale(scale, scale);
          const cracked = Math.max(0, (ms - CRACK_AT_MS) / (FALL_AT_MS - CRACK_AT_MS));
          if (cracked > 0) ctx.translate(Math.sin(ms / 11) * cracked * width * 0.012, 0);
          drawPlate();
          if (cracked > 0) {
            // The cracks run out from the middle.
            ctx.beginPath();
            for (const { corners } of SHARDS) {
              if (Math.hypot(...corners[0]) > cracked * 0.75) continue;
              corners.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * width, y * height) : ctx.lineTo(x * width, y * height)));
              ctx.closePath();
            }
            ctx.strokeStyle = 'rgba(255, 217, 207, 0.75)';
            ctx.lineWidth = 0.7;
            ctx.stroke();
          }
        } else {
          const t = (ms - FALL_AT_MS) / FALL_MS;
          for (const shard of SHARDS) {
            const p = Math.max(0, (t - shard.delay) / (1 - shard.delay));
            if (p >= 1) continue;
            ctx.save();
            ctx.globalAlpha *= Math.min(1, (1 - p) * 1.8);
            const [mx, my] = [shard.middle[0] * width, shard.middle[1] * height];
            ctx.translate(mx + shard.drift * width * 0.35 * p, my + (p * p * 1.5 - p * 0.15) * cardWidth);
            ctx.rotate(shard.spin * p);
            ctx.scale(1 - p * 0.45, 1 - p * 0.45);
            ctx.translate(-mx, -my);
            ctx.beginPath();
            shard.corners.forEach(([x, y], i) => {
              // Out past the plate's edge, so its border comes along.
              const [px, py] = [x * width * (Math.abs(x) === 0.5 ? 1.05 : 1), y * height * (Math.abs(y) === 0.5 ? 1.1 : 1)];
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            });
            ctx.closePath();
            ctx.clip();
            drawPlate();
            ctx.restore();
          }
        }
        ctx.restore();
      }}
    />
  );
}

/** How long the light runs out from the card. */
const BURST_MS = 700;

/**
 * Under a crumbling stamp: the card dims like any that is negated, and then
 * breaks out. The dark comes off in pieces and a gold light runs out from its edge.
 */
export function BreakOut({ width, height }: { width: number; height: number }) {
  const shapeRef = useRef<Konva.Shape>(null);
  const msRef = useRef(0);
  useEffect(() => {
    const layer = shapeRef.current?.getLayer();
    if (!layer || prefersReducedMotion()) return;
    const anim = new KonvaLib.Animation((frame) => {
      msRef.current = frame?.time ?? 0;
      if (msRef.current >= CRUMBLE_MS) anim.stop();
    }, layer);
    anim.start();
    return () => { anim.stop(); };
  }, []);
  return (
    <Shape
      ref={shapeRef}
      name="break-out"
      x={width / 2}
      y={height / 2}
      listening={false}
      perfectDrawEnabled={false}
      sceneFunc={(context) => {
        const ctx = context._context;
        const ms = msRef.current;
        if (ms < LAND_DELAY_MS || ms >= CRUMBLE_MS) return;
        ctx.save();
        ctx.fillStyle = 'rgba(20, 18, 20, 0.5)';
        if (ms < FALL_AT_MS) {
          ctx.globalAlpha *= landing(ms).opacity;
          ctx.beginPath();
          ctx.roundRect(-width / 2, -height / 2, width, height, 4);
          ctx.fill();
        } else {
          const p = Math.min(1, (ms - FALL_AT_MS) / BURST_MS);
          const out = 1 - (1 - p) ** 3;
          for (const { corners, middle, spin } of SHARDS) {
            ctx.save();
            ctx.globalAlpha *= 1 - p;
            ctx.translate(middle[0] * width * (1 + out * 0.7), middle[1] * height * (1 + out * 0.7));
            ctx.rotate(spin * 0.12 * out);
            ctx.beginPath();
            corners.forEach(([x, y], i) => ctx[i === 0 ? 'moveTo' : 'lineTo']((x - middle[0]) * width, (y - middle[1]) * height));
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
          const spread = out * width * 0.22;
          ctx.globalAlpha *= 1 - p;
          ctx.strokeStyle = '#ffd678';
          ctx.shadowColor = '#ffd678';
          ctx.shadowBlur = 12;
          ctx.lineWidth = 3 * (1 - p) + 0.5;
          ctx.beginPath();
          ctx.roundRect(-width / 2 - spread, -height / 2 - spread, width + spread * 2, height + spread * 2, 4 + spread);
          ctx.stroke();
        }
        ctx.restore();
      }}
    />
  );
}

/** `beats`: when each starts. Saving a card has one as the stamp lands on that card, and one as it breaks. */
const PULSES = {
  saves: { beats: [LAND_DELAY_MS + LAND_MS, FALL_AT_MS], ms: 620, swell: 0.32, light: '255, 214, 120' },
  stops: { beats: [LAND_DELAY_MS + LAND_MS], ms: 1100, swell: 0, light: '232, 120, 100' },
};

/**
 * A Lost Soul that works on a card in the battle, in time with the stamp on
 * that card. It swells twice in a gold light when it keeps the card from being
 * prevented ("Humble"), and only glows once, in the stamp's own red, when it
 * negates it ("Pigs").
 * Drawn over the table, because its own zone would cut it off.
 */
export function SoulPulse({ does, x, y, upsideDown, width, height, image }: {
  does: 'saves' | 'stops'; x: number; y: number; upsideDown: boolean; width: number; height: number; image: HTMLImageElement | undefined;
}) {
  const shapeRef = useRef<Konva.Shape>(null);
  const msRef = useRef(0);
  useEffect(() => {
    const layer = shapeRef.current?.getLayer();
    if (!layer) return;
    const anim = new KonvaLib.Animation((frame) => {
      msRef.current = frame?.time ?? 0;
      if (msRef.current >= CRUMBLE_MS) anim.stop();
    }, layer);
    anim.start();
    return () => { anim.stop(); };
  }, []);
  return (
    <Shape
      ref={shapeRef}
      x={x + width / 2}
      y={y + height / 2}
      rotation={upsideDown ? 180 : 0}
      listening={false}
      perfectDrawEnabled={false}
      sceneFunc={(context) => {
        const ctx = context._context;
        const { beats, ms, swell, light } = PULSES[does];
        const p = beats.map((start) => (msRef.current - start) / ms).find((t) => t > 0 && t < 1);
        if (!image || p === undefined) return;
        // Up quickly, down slowly.
        const beat = Math.sin(Math.PI * p ** 0.6);
        const scale = prefersReducedMotion() ? 1 : 1 + swell * beat;
        ctx.save();
        ctx.scale(scale, scale);
        ctx.translate(-width / 2, -height / 2);
        for (const [spread, alpha] of [[14, 0.14], [9, 0.22], [5, 0.4], [2, 1]]) {
          ctx.beginPath();
          ctx.roundRect(-spread, -spread, width + spread * 2, height + spread * 2, 4 + spread);
          // Around the card only, so the shield on it stays in sight.
          ctx.roundRect(0, 0, width, height, 4);
          ctx.fillStyle = `rgba(${light}, ${alpha * beat})`;
          ctx.fill('evenodd');
        }
        if (scale > 1) {
          ctx.beginPath();
          ctx.roundRect(0, 0, width, height, 4);
          ctx.clip();
          ctx.drawImage(image, 0, 0, width, height);
        }
        ctx.restore();
      }}
    />
  );
}
