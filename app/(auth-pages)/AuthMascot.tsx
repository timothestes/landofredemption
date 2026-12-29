'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import BaboonyTim, { type TimMood } from '@/app/learn/components/BaboonyTim';
import { ART_SIZE } from '@/app/learn/components/baboonyTimGaze';
import { usePrefersReducedMotion } from '@/app/learn/components/usePrefersReducedMotion';
import { useTimTease } from '@/app/learn/components/useTimTease';
import { CHRISTMAS } from '@/lib/christmas';
import { cn } from '@/lib/utils';
import { MAX_LEAN, UNWATCHED, caretX, faceFor, fieldGaze, lookAcross, type Watched } from './authMascotFace';

/** The ring around the round window he is seen through. */
const RING_PX = 2;
/**
 * The part of his drawing the window shows, in drawing units: his head, ear
 * to ear, and just enough under his chin for his tongue. No more of his chest
 * than that: his hands come up from the bottom of the ring, and arms laid
 * across a chest look like a second pair. The sitting figure, not the head
 * alone, which stops at the neck and would have to sit against the ring.
 */
const WINDOW = { left: 180, top: 50, size: 640 };
/** The window's cut. At Christmas it is open above its middle, so his santa hat stands out of the ring. */
const CUT = CHRISTMAS ? 'inset(-50% 0 0 0 round 0 0 50% 50%)' : 'circle(50%)';
/** His whole drawing, laid so that WINDOW fills the box this is in. Also the box bananas fall in (useTimTease's `layer`). */
const WHOLE: CSSProperties = {
  position: 'absolute',
  left: `${(-WINDOW.left / WINDOW.size) * 100}%`,
  top: `${(-WINDOW.top / WINDOW.size) * 100}%`,
  width: `${(ART_SIZE / WINDOW.size) * 100}%`,
  aspectRatio: '1',
};
/** His neck, which he leans about, as a share of his drawing. */
const NECK = '50% 60%';
/** Bananas come to rest on the bottom of the ring: his feet, where they land in a lesson, are out of sight. */
const RIM = (WINDOW.top + WINDOW.size) / ART_SIZE + 0.03;

let measurer: CanvasRenderingContext2D | null | undefined;

/** How wide `text` is as the field draws it. */
function textWidth(field: HTMLInputElement, text: string): number {
  if (measurer === undefined) measurer = document.createElement('canvas').getContext('2d');
  if (!measurer) return 0;
  const style = getComputedStyle(field);
  measurer.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  return measurer.measureText(text).width;
}

/** How far to the side of him the caret in `field` is (Watched.across). */
function acrossTo(field: HTMLInputElement, seat: HTMLElement): number {
  const box = field.getBoundingClientRect();
  const style = getComputedStyle(field);
  const inset = parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth);
  // An email field does not say where its caret is: the end of what is typed stands in for it.
  const caret = field.selectionEnd ?? field.value.length;
  const tim = seat.getBoundingClientRect();
  return lookAcross(caretX(box, inset, textWidth(field, field.value.slice(0, caret))), tim.left + tim.width / 2, box.width);
}

/**
 * BaboonyTim on the sign-in, sign-up and reset-password pages, taking notice
 * of the form. He reads the email as it is typed, his eyes and head following
 * the caret, and his mouth opens at its @. He covers his eyes for the
 * password, and peeks through his fingers if it is put on show. Away from the
 * fields his eyes follow the mouse. A tap on him pulls a funny face; tap him
 * again and again and bananas rain down on him, as on /learn.
 *
 * He finds the fields himself, in the card he sits in (`data-auth-card`, on
 * the layout): an input named `email`, and one named `password` inside a
 * `data-password-field` box (PasswordField). The form needs to know nothing
 * about him. `idle` is the face he has until a field is entered.
 */
export default function AuthMascot({ idle = 'happy', className }: { idle?: TimMood; className?: string }) {
  const seat = useRef<HTMLSpanElement | null>(null);
  const [watched, setWatched] = useState<Watched>(UNWATCHED);

  useEffect(() => {
    const card = seat.current?.closest('[data-auth-card]');
    if (!card) return;
    const read = () => {
      const active = document.activeElement;
      const email = card.querySelector<HTMLInputElement>('input[name="email"]');
      const password = card.querySelector<HTMLInputElement>('input[name="password"]');
      // The password's Show button counts as the password field.
      const inPassword = password !== null && active !== null && (active === password || active.closest('[data-password-field]')?.contains(password) === true);
      const field = email !== null && active === email ? 'email' : inPassword ? 'password' : null;
      const shown = password?.type === 'text';
      const reading = field === 'email' ? email : field === 'password' && shown ? password : null;
      const across = reading && seat.current ? acrossTo(reading, seat.current) : null;
      const hasAt = email?.value.includes('@') ?? false;
      setWatched((was) => {
        const now: Watched = { field, shown, hasAt, across, touched: was.touched || field !== null };
        return (Object.keys(now) as Array<keyof Watched>).every((key) => now[key] === was[key]) ? was : now;
      });
    };
    // Read on the next frame: by then the focus has landed where it is going,
    // and a field whose Show button was pressed has been redrawn.
    let frame = 0;
    const soon = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(read);
    };
    const events = ['focusin', 'focusout', 'input', 'click', 'keyup'];
    events.forEach((type) => card.addEventListener(type, soon));
    window.addEventListener('resize', soon);
    return () => {
      cancelAnimationFrame(frame);
      events.forEach((type) => card.removeEventListener(type, soon));
      window.removeEventListener('resize', soon);
    };
  }, []);

  // Taps on him: faces, then bananas.
  const tim = useTimTease('body', '', RIM);
  // A tap gets a small bounce, not the head shake he gives in a lesson: in a ring a shake only rattles him against it.
  const move = tim.gestureFor();
  const gesture = move.gesture === 'raspberry' ? 'pop' : move.gesture;
  const face = faceFor(idle, watched);
  // With reduced motion he keeps still: his hands still cover his eyes, at once.
  const moving = !usePrefersReducedMotion();
  const lean = moving && watched.across !== null ? watched.across * MAX_LEAN : 0;

  return (
    <span
      ref={seat}
      data-auth-mascot={face.cover ?? watched.field ?? 'idle'}
      // touch-manipulation: tapping him fast must not zoom the page on a phone.
      className={cn('relative block aspect-square shrink-0 touch-manipulation', className)}
    >
      {/* The disc takes the theme's own muted surface: a pale one on the dark card read as a sticker. */}
      <span
        aria-hidden
        className="absolute inset-0 rounded-full border-border bg-muted"
        style={{ borderWidth: RING_PX }}
      />
      <span className="absolute" style={{ inset: RING_PX, clipPath: CUT }}>
        {/* He leans towards what he reads, about his neck. */}
        <span
          className="transition-transform duration-300 ease-out"
          style={{ ...WHOLE, transform: `rotate(${lean}deg)`, transformOrigin: NECK }}
        >
          <BaboonyTim
            variant="body"
            className="w-full"
            // His other faces are for the lessons. The angry one, for the bananas, loads if it is ever wanted.
            preloadMoods={[idle, 'happy']}
            followPointer
            gaze={watched.across === null ? null : fieldGaze(watched.across)}
            cover={face.cover}
            mood={tim.angry ? 'angry' : face.mood}
            mouthOpen={face.mouthOpen}
            funnyFace={tim.funnyFace}
            eyesShut={tim.eyesShut}
            snow={tim.snow}
            onTap={tim.onTap}
            gesture={gesture}
            gestureKey={move.gestureKey}
          />
        </span>
      </span>
      {/* Laid out as he is, but outside the window's cut, which would cut the bananas off. */}
      <span aria-hidden className="pointer-events-none absolute" style={{ inset: RING_PX }}>
        <span ref={tim.layer} style={WHOLE} />
      </span>
    </span>
  );
}
