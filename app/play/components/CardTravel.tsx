'use client';

// Cards travelling from one place on the online table to another.
//
// The table draws a card where it is, so a move would be a jump. This lifts a
// picture of the card off its old place and carries it to the new one, while
// the table keeps the real card out of sight. It aims at where the card is
// drawn at that moment, because the table often makes room for it on the way
// (the battle zone opens, a hand spreads out).

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { CardPose, LessonCanvasHandle } from '../lesson/lessonCanvasHandle';
import type { LessonSeat } from '../lesson/lessonGate';
import { cardTravels, departsAfter, TOSS, TOSS_HIT_MS, TOSS_MS, tossPose, TRAVEL_MS, type CardTravel, type TravelCard } from '../lib/cardTravel';

interface Flight {
  id: string;
  from: CardPose;
  before: TravelCard;
  after: TravelCard;
  startAt: number;
  /** It has arrived: the real card is back, and the picture goes once that is painted. */
  landed: boolean;
  /** The character it is tossed at, and whether it has hit. */
  toss?: { at: string; hit: boolean };
}

const NONE: (CardTravel & { pose: CardPose | null })[] = [];

/** How long the server may take to answer a drop. */
const DROP_ANSWER_MS = 2500;
const PILES = ['deck', 'discard', 'reserve'];
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const between = (a: number, b: number, t: number) => a + (b - a) * t;

/** Where a card lies, or the pile or zone it lies in. */
function poseAt(table: LessonCanvasHandle, id: string, { zone, side }: TravelCard, mySeat: LessonSeat): CardPose | null {
  const own = table.getCardPose(id);
  if (own) return own;
  if (side === 'shared') return null;
  const seat: LessonSeat = side === 'my' ? mySeat : mySeat === 0 ? 1 : 0;
  const isPile = PILES.includes(zone);
  const r = isPile ? table.getPileCardRect(zone, seat) : table.getZoneRect(zone, seat);
  if (!r) return null;
  return {
    x: r.x + r.width / 2,
    y: r.y + r.height / 2,
    width: Math.min(r.width, r.height / 1.4) * (isPile ? 1 : 0.8),
    angle: side === 'my' || zone === 'hand' ? 0 : 180,
  };
}

/**
 * `cards` is every card on the table by instance id, and a new map each time one
 * changes. While `active` is off nothing travels, and the first map after it
 * comes on is only looked at.
 */
export function useCardTravel(
  cards: ReadonlyMap<string, TravelCard>,
  tableRef: RefObject<LessonCanvasHandle | null>,
  mySeat: LessonSeat,
  active: boolean,
) {
  const [flights, setFlights] = useState<Flight[]>([]);
  const lastRef = useRef<ReadonlyMap<string, TravelCard> | null>(null);
  /** Where each picture is now, to go on from there if its card moves again. */
  const poses = useRef(new Map<string, CardPose>()).current;
  const droppedRef = useRef(new Map<string, number>());

  // Read while rendering, like useHandLayoutTween: the commit that follows
  // takes the cards off their old places.
  const leaving = useMemo(() => {
    const table = tableRef.current;
    if (!active || !lastRef.current || !table) return NONE;
    const still = document.hidden || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) return NONE;
    const travels = cardTravels(lastRef.current, cards)
      // A card this player dragged is already where they put it.
      .filter((t) => performance.now() - (droppedRef.current.get(t.id) ?? -Infinity) > DROP_ANSWER_MS)
      .map((t) => ({ ...t, pose: poses.get(t.id) ?? poseAt(table, t.id, t.from, mySeat) }));
    return travels.length > 0 ? travels : NONE;
  }, [cards, tableRef, mySeat, active, poses]);

  /** The last `leaving` that `flights` was given. */
  const [sentOff, setSentOff] = useState(leaving);
  // Before paint, so the real cards are never seen at their new places first.
  useLayoutEffect(() => {
    const was = lastRef.current;
    lastRef.current = active ? cards : null;
    const table = tableRef.current;
    const now = performance.now();
    const lastTurn = Math.max(...leaving.map((t) => t.turn));
    const next = leaving.flatMap(({ id, from, to, turn, pose }): Flight[] =>
      table && pose && poseAt(table, id, to, mySeat)
        ? [{
          id, from: pose, before: from, after: to, startAt: now + departsAfter(turn, lastTurn), landed: false,
          ...(from.zone === 'battle' && to.zone === 'discard' && to.tossedAt && { toss: { at: to.tossedAt, hit: false } }),
        }]
        : []);
    // A picture on its way to a place its card has left again, or been dropped from.
    const isStale = ({ id, after }: Flight) => {
      const card = cards.get(id);
      return !card || card.zone !== after.zone || card.side !== after.side;
    };
    setFlights((old) => (next.length > 0 || old.some(isStale) ? [...old.filter((f) => !isStale(f)), ...next] : old));
    setSentOff(leaving);
    // Only the first move after a drop is the drop.
    for (const id of droppedRef.current.keys()) {
      if (was?.get(id)?.zone !== cards.get(id)?.zone) droppedRef.current.delete(id);
    }
  }, [leaving, cards, tableRef, mySeat, active]);

  const land = useCallback((flight: Flight) => {
    setFlights((old) => old.map((f) => (f === flight ? { ...f, landed: true } : f)));
  }, []);
  const hit = useCallback((id: string) => {
    setFlights((old) => old.map((f) => (f.id === id && f.toss ? { ...f, toss: { ...f.toss, hit: true } } : f)));
  }, []);
  const remove = useCallback((id: string) => {
    setFlights((old) => (old.some((f) => f.id === id) ? old.filter((f) => f.id !== id) : old));
  }, []);
  /** This player let go of these cards on the table: they do not travel there again. */
  const markDropped = useCallback((ids: Iterable<string>) => {
    for (const id of ids) droppedRef.current.set(id, performance.now());
  }, []);

  /** Cards the table keeps out of sight, with the zone each comes from. Right from
   *  the first render, so that nothing takes them for arrived. */
  const travelingIds = useMemo(() => new Map([
    ...flights.filter((f) => !f.landed).map((f) => [f.id, f.before.zone] as const),
    ...(leaving === sentOff ? [] : leaving.map((t) => [t.id, t.from.zone] as const)),
  ]), [flights, leaving, sentOff]);
  /** Tossed cards that have not hit yet: their character is not decreased so far. */
  const tossedIds = useMemo(() => new Set([
    ...flights.filter((f) => f.toss && !f.toss.hit).map((f) => f.id),
    ...(leaving === sentOff ? [] : leaving.filter((t) => t.to.tossedAt).map((t) => t.id)),
  ]), [flights, leaving, sentOff]);
  return { travelingIds, tossedIds, markDropped, cancelTravel: remove, layer: { flights, land, hit, remove, poses, tableRef, mySeat } };
}

type Layer = ReturnType<typeof useCardTravel>['layer'];

export function CardTravelLayer({ flights, ...rest }: Layer) {
  return flights.map((f) => (f.toss
    ? <TossedCard key={`${f.id}-${f.startAt}`} flight={f} toss={f.toss} {...rest} />
    : <TravelingCard key={`${f.id}-${f.startAt}`} flight={f} {...rest} />));
}

function TravelingCard({ flight, land, remove, poses, tableRef, mySeat }: Omit<Layer, 'flights'> & { flight: Flight }) {
  const { id, from, before, after, startAt, landed } = flight;
  const box = useRef<HTMLDivElement>(null);
  const face = useRef<HTMLImageElement>(null);
  const back = useRef<HTMLImageElement>(null);

  const draw = useCallback((now: number) => {
    const t = Math.min(1, Math.max(0, (now - startAt) / TRAVEL_MS));
    const to = (tableRef.current && poseAt(tableRef.current, id, after, mySeat)) ?? from;
    const p = ease(t);
    // A back looks the same either way up, so it is not spun.
    const end = after.faceUp ? to.angle : from.angle;
    const start = before.faceUp ? from.angle : end;
    // The short way round.
    const turn = ((((end - start) % 360) + 540) % 360) - 180;
    const pose = { x: between(from.x, to.x, p), y: between(from.y, to.y, p), width: between(from.width, to.width, p), angle: start + turn * p };
    poses.set(id, pose);
    // It turns over in the first part, so a card from a hidden place can be read for most of the way.
    const over = before.faceUp !== after.faceUp ? Math.min(1, t / 0.6) : 1;
    const showsFace = over < 0.5 ? before.faceUp : after.faceUp;
    if (face.current) face.current.style.visibility = showsFace ? 'visible' : 'hidden';
    if (back.current) back.current.style.visibility = showsFace ? 'hidden' : 'visible';
    if (box.current) {
      const lift = Math.sin(Math.PI * p);
      const scale = (pose.width / 100) * (1 + 0.18 * lift);
      box.current.style.transform = `translate(${pose.x - 50}px, ${pose.y - 70}px) rotate(${pose.angle}deg) scale(${scale * Math.max(0.03, Math.abs(1 - 2 * over))}, ${scale})`;
      box.current.style.boxShadow = `0 10px 24px rgba(0, 0, 0, ${0.55 * lift})`;
    }
    return t >= 1;
  }, [id, from, before, after, startAt, mySeat, poses, tableRef]);

  // At its old place before the table is painted without it.
  useLayoutEffect(() => {
    draw(performance.now());
    return () => { poses.delete(id); };
  }, [draw, poses, id]);
  useEffect(() => {
    let frame = 0;
    // Konva paints on the frame after a change, so the picture waits for the real card.
    let framesLeft = 2;
    const step = (now: number) => {
      const arrived = draw(now);
      if (landed && framesLeft-- === 0) return remove(id);
      if (!landed && arrived) return land(flight);
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [draw, flight, id, landed, land, remove]);

  const picture = { position: 'absolute', inset: 0, width: '100%', height: '100%', borderRadius: 5, objectFit: 'fill' } as const;
  return (
    <div
      ref={box}
      aria-hidden
      data-traveling-card={id}
      style={{ position: 'fixed', left: 0, top: 0, width: 100, height: 140, pointerEvents: 'none', zIndex: 15, willChange: 'transform', borderRadius: 5 }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={back} src="/gameplay/cardback.webp" alt="" style={picture} />
      {/* A card that stays hidden from this viewer is never given a face. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {(before.faceUp || after.faceUp) && <img ref={face} crossOrigin="anonymous" src={after.faceUp ? after.img : before.img} alt="" style={picture} />}
    </div>
  );
}

const HIT_MS = 420;
/** How far the character that is hit gives way, in widths of a card. */
const JOLT = 0.1;

/** A tossed Enhancement, thrown at a character on its way to the discard pile. */
function TossedCard({ flight, toss, hit, land, remove, poses, tableRef, mySeat }: Omit<Layer, 'flights'> & { flight: Flight; toss: { at: string } }) {
  const { id, from, before, after, startAt, landed } = flight;
  const { at } = toss;
  const box = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  /** Where the character was last seen: it may be discarded meanwhile. */
  const target = useRef<CardPose | null>(null);
  const jolted = useRef(false);

  const draw = useCallback((now: number) => {
    const ms = now - startAt;
    const table = tableRef.current;
    if (ms < TOSS_HIT_MS || !target.current) target.current = table?.getCardPose(at) ?? target.current;
    const to = (table && poseAt(table, id, after, mySeat)) ?? from;
    const mark = target.current ?? to;
    const p = tossPose(ms, from, mark, to, from.width);
    const width = between(from.width, to.width, p.fallen) * p.size;
    // The short way round.
    const straighten = ((((to.angle - from.angle) % 360) + 540) % 360) - 180;
    const angle = from.angle + p.turn + straighten * p.fallen;
    poses.set(id, { x: p.x, y: p.y, width, angle });
    if (box.current) {
      const up = ms < TOSS_HIT_MS ? Math.min(1, Math.max(0, ms) / TOSS.windUp) : 1 - p.fallen;
      box.current.style.transform = `translate(${p.x - 50}px, ${p.y - 70}px) rotate(${angle}deg) scale(${width / 100})`;
      box.current.style.boxShadow = `0 12px 26px rgba(0, 0, 0, ${0.6 * up})`;
    }
    const since = (ms - TOSS_HIT_MS) / HIT_MS;
    if (ring.current) {
      const out = 1 - (1 - Math.min(1, Math.max(0, since))) ** 3;
      ring.current.style.opacity = since >= 0 && since < 1 ? String(0.9 * (1 - since)) : '0';
      ring.current.style.transform = `translate(${mark.x - 50}px, ${mark.y - 50}px) scale(${(mark.width / 100) * (0.4 + 1.3 * out)})`;
    }
    if (since >= 0 && !jolted.current) {
      jolted.current = true;
      const far = Math.hypot(mark.x - from.x, mark.y - from.y) || 1;
      table?.joltCard?.(at, { x: ((mark.x - from.x) / far) * mark.width * JOLT, y: ((mark.y - from.y) / far) * mark.width * JOLT });
      hit(id);
    }
    return ms >= TOSS_MS;
  }, [id, at, from, after, startAt, mySeat, poses, tableRef, hit]);

  // At its old place before the table is painted without it.
  useLayoutEffect(() => {
    draw(performance.now());
    return () => { poses.delete(id); };
  }, [draw, poses, id]);
  useEffect(() => {
    let frame = 0;
    // Konva paints on the frame after a change, so the picture waits for the real card.
    let framesLeft = 2;
    const step = (now: number) => {
      const arrived = draw(now);
      if (landed && framesLeft-- === 0) return remove(id);
      if (!landed && arrived) return land(flight);
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [draw, flight, id, landed, land, remove]);

  const fixed = { position: 'fixed', left: 0, top: 0, width: 100, pointerEvents: 'none', willChange: 'transform' } as const;
  return (
    <>
      <div ref={ring} aria-hidden style={{ ...fixed, height: 100, zIndex: 14, opacity: 0, borderRadius: '50%', border: '5px solid #ffd9cf', boxShadow: '0 0 26px 6px rgba(232, 160, 144, 0.75), inset 0 0 20px rgba(232, 160, 144, 0.6)' }} />
      <div ref={box} aria-hidden data-traveling-card={id} data-tossed-at={at} style={{ ...fixed, height: 140, zIndex: 15, borderRadius: 5 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img crossOrigin="anonymous" src={before.img} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', borderRadius: 5, objectFit: 'fill' }} />
      </div>
    </>
  );
}
