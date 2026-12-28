'use client';

// Cards travelling from one place on the table to another.
//
// The table draws a card where it is, so a move would be a jump. This lifts a
// picture of the card off its old place and carries it to the new one, while
// the table keeps the real card out of sight (the 'flying' mark). It aims at
// where the card is drawn at that moment, because the table often makes room
// for it while it is on its way.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CardPose, LessonCanvasHandle } from '@/app/play/lesson/lessonCanvasHandle';
import { getCardImageUrl } from '@/app/shared/utils/cardImageUrl';
import { defOf, type Player } from '@/lib/battleRules/engine';
import type { GameState } from '@/lib/battleRules/game';
import { cardMoves, departures, faceSeen, FLIGHT_MS, SETTLE_MS, SETTLE_PACE_MS, SHOWN_MS } from './flights';
import { PANEL_Z } from './GamePanel';
import { rowId } from './tableRows';

interface Flight {
  card: number;
  img: string;
  from: Pose;
  to: string;
  owner: Player;
  /** Whose Land of Redemption, for a rescued soul. */
  side: Player;
  faceBefore: boolean;
  faceAfter: boolean;
  startAt: number;
  shown: boolean;
  /** The person dragged it there: it only settles into its place. */
  dropped: boolean;
}

/** A card the person dragged, and where they let go of it. */
export interface Dropped {
  card: number;
  pose: CardPose;
}

const PILES = ['deck', 'discard', 'reserve'];
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const between = (a: number, b: number, t: number) => a + (b - a) * t;
const stillness = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A pile has no turn of its own. */
type Pose = Omit<CardPose, 'angle'> & { angle?: number };

/** Where a card lies, or the pile it lies in. */
function poseAt(canvas: LessonCanvasHandle, card: number, zone: string, owner: Player, side: Player): Pose | null {
  const own = PILES.includes(zone) || zone === 'redeemed' ? null : canvas.getCardPose(rowId(card));
  if (own) return own;
  const r = PILES.includes(zone) ? canvas.getPileCardRect(zone, owner)
    : canvas.getZoneRect(zone === 'redeemed' ? 'land-of-redemption' : zone === 'bondage' ? 'land-of-bondage' : zone === 'pile' || zone === 'played' ? 'territory' : zone, zone === 'redeemed' ? side : owner);
  if (!r) return null;
  const width = Math.min(r.width, r.height / 1.4) * (PILES.includes(zone) ? 1 : 0.8);
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, width };
}

const lasts = (f: Pick<Flight, 'shown' | 'dropped'>) => (f.shown ? 2 * FLIGHT_MS + SHOWN_MS : f.dropped ? SETTLE_MS : FLIGHT_MS);

/**
 * `depart` must run just before the table is given its new rows, while the cards
 * still lie where they were. It returns how long the cards will be on their way.
 */
export function useCardFlights(canvas: LessonCanvasHandle | null, me: Player) {
  const [flights, setFlights] = useState<Flight[]>([]);
  /** Where each card in the air is now, to go on from there if it moves again. */
  const poses = useRef(new Map<number, Pose>());

  const depart = useCallback((was: GameState, now: GameState, used: readonly number[], revealed: (card: number) => boolean, dropped: Dropped | null): number => {
    if (!canvas || was === now || document.hidden || stillness()) return 0;
    const moves = cardMoves(was, now, used).flatMap((m) => {
      const { owner, side } = now.cards[m.card];
      // The table has already taken a dropped card out of the person's hand.
      const from = (dropped?.card === m.card ? dropped.pose : null) ?? poses.current.get(m.card) ?? poseAt(canvas, m.card, m.from, owner, was.cards[m.card].side);
      return from ? [{ ...m, owner, side, pose: from }] : [];
    });
    if (moves.length === 0) return 0;
    const at = departures(moves.length);
    const start = performance.now();
    const next = moves.map((m, i): Flight => ({
      card: m.card, img: defOf(now.cards[m.card]).imgFile, from: m.pose, to: m.to, owner: m.owner, side: m.side,
      faceBefore: faceSeen(was, me, m.card, m.from, was.cards[m.card].shown === true), faceAfter: faceSeen(now, me, m.card, m.to, revealed(m.card)),
      startAt: start + at[i], shown: m.shown, dropped: dropped?.card === m.card,
    }));
    const moving = new Set(next.map((f) => f.card));
    setFlights((old) => [...old.filter((f) => !moving.has(f.card)), ...next]);
    return Math.max(...next.map((f) => f.startAt - start + lasts(f)));
  }, [canvas, me]);

  const land = useCallback((flight: Flight) => {
    poses.current.delete(flight.card);
    setFlights((old) => old.filter((f) => f !== flight));
  }, []);

  return { flights, depart, land, poses };
}

export function CardFlights({ canvas, flights, land, poses }: { canvas: LessonCanvasHandle | null } & Omit<ReturnType<typeof useCardFlights>, 'depart'>) {
  if (!canvas) return null;
  return flights.map((f) => <FlyingCard key={`${f.card}-${f.startAt}`} canvas={canvas} flight={f} land={land} poses={poses.current} />);
}

function FlyingCard({ canvas, flight: f, land, poses }: { canvas: LessonCanvasHandle; flight: Flight; land: (f: Flight) => void; poses: Map<number, Pose> }) {
  const box = useRef<HTMLDivElement>(null);
  const face = useRef<HTMLImageElement>(null);
  const back = useRef<HTMLImageElement>(null);
  /** Where a card that settles was last drawn, and when. */
  const last = useRef({ pose: f.from, at: Infinity });

  const draw = useCallback((now: number) => {
    const elapsed = Math.max(0, now - f.startAt);
    const to = poseAt(canvas, f.card, f.to, f.owner, f.side) ?? f.from;
    let from = f.from;
    let target = to;
    let t = elapsed / FLIGHT_MS;
    let lift = f.dropped ? 0 : 0.18;
    if (f.shown) {
      const band = canvas.getZoneRect('battle', f.owner);
      const middle: Pose = band ? { x: band.x + band.width / 2, y: band.y + band.height / 2, width: Math.max(f.from.width, to.width) * 1.5, angle: 0 } : to;
      if (elapsed < FLIGHT_MS + SHOWN_MS) {
        target = middle;
        t = Math.min(1, t);
      } else {
        from = middle;
        t = (elapsed - FLIGHT_MS - SHOWN_MS) / FLIGHT_MS;
      }
      lift = 0;
    }
    let p = ease(Math.min(1, t));
    const settles = f.dropped && !f.shown;
    if (settles) {
      // Its place is only found once it is in play, so it goes on from where it is, and never jumps when that moves.
      from = last.current.pose;
      p = 1 - Math.exp(-Math.max(0, now - last.current.at) / SETTLE_PACE_MS);
    }
    // A back looks the same either way up, and a pile takes a card as it comes: no need to spin it.
    const end = (f.faceAfter || f.shown ? target.angle : undefined) ?? from.angle ?? 0;
    const start = (f.faceBefore || f.shown ? from.angle : undefined) ?? end;
    // The short way round.
    const turn = ((((end - start) % 360) + 540) % 360) - 180;
    const pose = { x: between(from.x, target.x, p), y: between(from.y, target.y, p), width: between(from.width, target.width, p), angle: start + turn * p };
    poses.set(f.card, pose);
    last.current = { pose, at: now };
    // It turns over in the first half, so a card coming out of a hidden place is read for most of the way.
    const flipping = f.faceBefore !== f.faceAfter || (f.shown && !f.faceBefore);
    const over = flipping ? Math.min(1, elapsed / (FLIGHT_MS * 0.6)) : 1;
    const seen = over < 0.5 ? f.faceBefore : f.shown || f.faceAfter;
    if (face.current) face.current.style.visibility = seen ? 'visible' : 'hidden';
    if (back.current) back.current.style.visibility = seen ? 'hidden' : 'visible';
    if (box.current) {
      const scale = (pose.width / 100) * (1 + lift * Math.sin(Math.PI * p));
      box.current.style.transform = `translate(${pose.x - 50}px, ${pose.y - 70}px) rotate(${pose.angle}deg) scale(${scale * Math.max(0.03, Math.abs(1 - 2 * over))}, ${scale})`;
    }
    return elapsed >= lasts(f) && (!settles || Math.hypot(target.x - pose.x, target.y - pose.y) < 1);
  }, [canvas, f, poses]);

  // Drawn at its old place before the table is painted without it.
  useLayoutEffect(() => {
    draw(performance.now());
  }, [draw]);
  useEffect(() => {
    let frame = 0;
    const step = (now: number) => {
      if (draw(now)) land(f);
      else frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [draw, land, f]);

  const picture = { position: 'absolute', inset: 0, width: '100%', height: '100%', borderRadius: 5, objectFit: 'fill' } as const;
  return (
    <div
      ref={box}
      aria-hidden
      data-flying-card={f.card}
      style={{ position: 'fixed', left: 0, top: 0, width: 100, height: 140, pointerEvents: 'none', zIndex: PANEL_Z - 1, willChange: 'transform', borderRadius: 5, boxShadow: '0 10px 24px rgba(0, 0, 0, 0.55)' }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={back} src="/gameplay/cardback.webp" alt="" style={picture} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {(f.faceBefore || f.faceAfter || f.shown) && <img ref={face} src={getCardImageUrl(f.img)} alt="" style={picture} />}
    </div>
  );
}
