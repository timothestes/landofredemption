"use client";

import { useEffect, useRef, useState } from "react";
import { IoClose } from "react-icons/io5";
import { CARD_IMAGE_ASPECT_RATIO } from "@/app/shared/utils/cardImageUrl";
import { cn } from "@/lib/utils";
import { earnedOnRoad } from "./achievements";
import { beat, beaten } from "./beaten";
import { CARDS, PRIZES } from "./cards";
import { draw } from "./draw";
import { LEGS, LESSONS, ROAD_END, canPlay, duck, herodInSight, isNew, legAt, newAhead, newGame, playCard, press, release, step, throwStone, type CardKey, type Game, type New, type Skill } from "./game";
import MagiHome from "./magi-home";
import { LevelPicker, MAIN, Panel, QUIET, Settled, SoundButton, StoneButton } from "./panel";
import { LEVELS, newRoad } from "./road";
import { gameSounds, play, setHooves, setLevel, setMood, startSound } from "./sound";
import { EarnedLine, EarnedNotice, useEarned } from "./use-earned";
import { useGameCanvas } from "./use-game-canvas";

/** How far ahead of each new thing they are told of it. */
const TELL = 600;
/** The same for what is new on a level, to read while they hurry on. */
const TELL_NEW = 900;
/** Seconds they are told that they have fewer pushes up, once a man has fallen behind. */
const TELL_FEWER = 3.5;
/** Seconds a played card is held up to be seen. */
const SHOW_PLAYED = 1.8;
/** Each card's own place in the hand and its number key, whatever else is held. */
const PLACES: CardKey[] = ["angel", "shield", "magi"];
const JUMP_KEYS = [" ", "ArrowUp", "w", "W"];
const DUCK_KEYS = ["ArrowDown", "s", "S"];
/** They walk to the left, so the stones go that way. */
const THROW_KEYS = ["ArrowLeft", "a", "A"];

/**
 * The three magi follow the star to Bethlehem: one press jumps, another in the
 * air boosts the front man off a companion, holding down ducks, and each hit
 * leaves a wise man behind, to be met again on a roof further on. Each of these is asked for on its own
 * first, well before it is wanted. On a touch
 * screen the right half jumps and the left half ducks, or kneels at the house. Real cards caught on the way go
 * to a hand, and do what they say when played. At the house they lay down their gifts, and a
 * card lies face down, to be turned over, the first time they finish each of the LEVELS. That opens the next. Fills the dialog it is in (StarScene).
 */
export default function MagiGame({ onExit }: { onExit: () => void }) {
  // Playing on after the walk home starts everything over, from the first step in the desert.
  const [round, setRound] = useState(() => ({ n: 0, level: Math.min(beaten() + 1, LEVELS.length) }));
  return <Round key={round.n} level={round.level} onExit={onExit} onAgain={(level) => setRound({ n: round.n + 1, level })} />;
}

/** From the desert: the first level has a road of its own, and the others a new one each time. */
const setOut = (level: number, learned?: Game["learned"]) => newGame(0, learned, level > 1 ? newRoad(Math.random, level) : undefined);

function Round({ level: from, onExit, onAgain }: { level: number; onExit: () => void; onAgain: (level: number) => void }) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [first] = useState(() => setOut(from));
  const game = useRef<Game>(first);
  const [phase, setPhase] = useState<Game["phase"]>("walking");
  const [leg, setLeg] = useState(0);
  const [men, setMen] = useState(3);
  const [teach, setTeach] = useState<Skill | null>(null);
  const [stones, setStones] = useState(0);
  const [touch, setTouch] = useState(false);
  /** The finger that is holding a jump, and the one holding a duck. */
  const fingers = useRef<{ jump: number | null; duck: number | null }>({ jump: null, duck: null });
  const [newOne, setNewOne] = useState(false);
  const [ahead, setAhead] = useState<New | null>(null);
  const [climbed, setClimbed] = useState(false);
  const [fewer, setFewer] = useState(false);
  const [hand, setHand] = useState<{ id: number; card: CardKey; ready: boolean }[]>([]);
  const [played, setPlayed] = useState<Game["played"]>(null);
  const [everPlayed, setEverPlayed] = useState(false);
  const [herod, setHerod] = useState(false);
  const [goingHome, setGoingHome] = useState(false);
  const [allGiven, setAllGiven] = useState(false);
  const [uncovered, setUncovered] = useState(false);
  /** Whether this level has been finished for the first time, and so has its prize to turn over. */
  const [prize, setPrize] = useState(false);
  /** The highest level they can go to. */
  const [reached, setReached] = useState(() => Math.max(from, Math.min(beaten() + 1, LEVELS.length)));
  /** The game waits while they look at the levels. */
  const [choosing, setChoosing] = useState(false);

  /** Whether this walk began in the desert. */
  const whole = useRef(true);
  /** The game that has been counted as a win. */
  const won = useRef<Game | null>(null);
  const earned = useEarned();

  const heard = useRef<ReturnType<typeof gameSounds>["mark"] | null>(null);
  // It plays on through the walk home.
  useEffect(() => startSound(from), [from]);

  const pictures = useRef({} as Record<CardKey, HTMLImageElement>);
  useEffect(() => {
    setTouch(window.matchMedia("(hover: none)").matches);
  }, []);

  useGameCanvas(
    canvas,
    (dt) => {
      if (!choosing) step(game.current, dt);
    },
    (ctx, view, still) => {
      const g = game.current;
      const { mark, sounds } = gameSounds(g, heard.current);
      heard.current = mark;
      sounds.forEach(play);
      setMood(g.dist >= ROAD_END ? "house" : legAt(g.dist) === 2 && g.phase === "walking" ? "herod" : "road");
      setLevel(g.road.level);
      setHooves(!choosing && g.phase === "walking" && herodInSight(g));
      earned.tell(earnedOnRoad(g, whole.current));
      setPhase(g.phase);
      if (g.phase === "arrived" && won.current !== g) {
        won.current = g;
        setPrize(g.road.level > beaten());
        beat(g.road.level);
        setReached((was) => Math.max(was, Math.min(g.road.level + 1, LEVELS.length)));
      }
      setLeg(legAt(g.dist));
      setMen(g.men.length);
      const next = LESSONS.find(({ x }) => x > g.dist);
      setTeach(next && next.x - g.dist < TELL && !g.learned[next.skill] ? next.skill : null);
      setNewOne(isNew(g.road) && g.dist < TELL);
      setAhead(newAhead(g, TELL_NEW));
      setStones(g.stones);
      if (g.grounded && g.y > 0) setClimbed(true);
      setFewer(g.fallen.some((man) => g.time - man.at < TELL_FEWER));
      // The same array while nothing in it has changed, so React has nothing to do.
      setHand((was) => {
        const now = g.hand.map((c) => ({ ...c, ready: canPlay(g, c.card) }));
        return was.length === now.length && was.every((c, i) => c.id === now[i].id && c.ready === now[i].ready) ? was : now;
      });
      setPlayed(g.played && g.time - g.played.at < SHOW_PLAYED ? g.played : null);
      if (g.played) setEverPlayed(true);
      setHerod(g.herod !== null && g.herod.next < 4);
      setAllGiven(g.phase === "arrived" && g.given.length === g.men.length && g.time - g.gaveAt > 1.1);
      for (const key of Object.keys(CARDS) as CardKey[]) {
        if (pictures.current[key]) continue;
        pictures.current[key] = new Image();
        pictures.current[key].src = CARDS[key].src;
      }
      draw(ctx, g, view, still, pictures.current);
    },
  );

  useEffect(() => {
    if (allGiven && !prize) play("win");
  }, [allGiven, prize]);

  // In the browser before it is turned over.
  const { level } = game.current.road;
  useEffect(() => {
    new Image().src = PRIZES[level - 1].src;
  }, [level]);

  const jump = () => press(game.current);
  const crouch = (down: boolean) => duck(game.current, down);
  const toss = () => throwStone(game.current);
  const touched = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" && e.clientX < window.innerWidth / 2) {
      fingers.current.duck = e.pointerId;
      crouch(true);
    } else {
      fingers.current.jump = e.pointerId;
      jump();
    }
  };

  useEffect(() => {
    if (choosing) return;
    const down = (e: KeyboardEvent) => {
      const g = game.current;
      const chosen = g.hand.find((c) => c.card === PLACES[Number(e.key) - 1]);
      if (chosen) playCard(g, chosen.id);
      if (DUCK_KEYS.includes(e.key) && g.phase !== "lost" && canvas.current) {
        e.preventDefault();
        if (!e.repeat) crouch(true);
      }
      if (THROW_KEYS.includes(e.key) && !e.repeat) toss();
      // At the house they jump too. The space bar then presses no button there; Enter does.
      if (!JUMP_KEYS.includes(e.key) || g.phase === "lost" || !canvas.current) return;
      e.preventDefault();
      if (!e.repeat) jump();
    };
    const up = (e: KeyboardEvent) => {
      if (DUCK_KEYS.includes(e.key)) crouch(false);
      if (!JUMP_KEYS.includes(e.key)) return;
      release(game.current);
      if (game.current.phase === "arrived" && canvas.current) e.preventDefault();
    };
    const lifted = (e: PointerEvent) => {
      if (e.pointerId === fingers.current.duck) {
        fingers.current.duck = null;
        crouch(false);
      }
      if (e.pointerId === fingers.current.jump) {
        fingers.current.jump = null;
        release(game.current);
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("pointerup", lifted);
    window.addEventListener("pointercancel", lifted);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("pointerup", lifted);
      window.removeEventListener("pointercancel", lifted);
    };
  }, [choosing]);

  const begin = (g: Game) => {
    game.current = g;
    whole.current = g.dist === LEGS[0].at;
    setPhase("walking");
    setAllGiven(false);
    setUncovered(false);
    setChoosing(false);
  };
  const go = (to: number) => begin(setOut(to, game.current.learned));
  /** On the same road, from the start of the stretch they lost on. */
  const retry = () => begin(newGame(leg, game.current.learned, game.current.road));
  const choose = () => {
    // Whatever was held down is let go of while the game waits.
    crouch(false);
    release(game.current);
    fingers.current = { jump: null, duck: null };
    setChoosing(true);
  };

  const say = (withTouch: string, withKeys: string) => (touch ? withTouch : withKeys);
  const lessons: Record<Skill, string | null> = {
    jump: say("Tap the right side to jump", "Press space to jump"),
    duck: say("Hold the left side to duck", "Hold the down arrow to duck"),
    throw: stones > 0 ? say("Tap the stone to throw one", "Press the left arrow to throw a stone") : null,
    boost: men > 1 ? say("Tap again in mid-air to double jump", "Press space again in mid-air to double jump") : null,
    boostTwice: men > 2 ? say("Tap twice in mid-air to triple jump", "Press space twice in mid-air to triple jump") : null,
  };
  const news: Record<New, string | null> = {
    clouds: men === 3 ? "Triple jump to the clouds for the cards" : "It takes all 3 wise men to reach the clouds",
    devil: "A dust devil throws you up to the stones, but mind the landing",
    shepherd: "The shepherd will knock out three guards for you",
    highGuard: "Some guards jump. Walk under them, or wait for them to land and jump over.",
    lion: "Lions leap at you. Duck under them.",
    robber: "Robbers throw pots of fire. Watch where they land.",
    chasm: "Jump the chasms",
    trash: "Watch the windows, and jump what they throw out",
    boulder: "Jump over the boulders when they're low, and walk under them when they're high",
    camel: "Stay on the road to find a camel who will clear the way",
    rider: "Jump over the horsemen, or throw a stone",
  };
  const next = level < LEVELS.length ? level + 1 : null;
  const card = PRIZES[level - 1];
  const came = men === 3 ? "All three wise men made it!" : men === 2 ? "Two wise men made it!" : "One wise man made it!";
  const wayOn = (
    <div className="flex flex-wrap justify-center gap-2 sm:gap-3">
      {next && (
        <button type="button" autoFocus={!prize} className={MAIN} onClick={() => go(next)}>
          Go to level {next}
        </button>
      )}
      <button type="button" className={next ? QUIET : MAIN} onClick={() => setGoingHome(true)}>
        Take them home
      </button>
      <button type="button" className={QUIET} onClick={choose}>
        Levels
      </button>
      {!next && (
        <button type="button" className={QUIET} onClick={onExit}>
          Done
        </button>
      )}
    </div>
  );
  const hint = played
    ? null
    : teach
      ? lessons[teach]
      : fewer && men > 0
        ? men === 2
          ? "2 wise men left: you can only double jump"
          : "1 wise man left: no double jump until you find another"
        : leg === 1 && !climbed && !isNew(game.current.road)
          ? "Jump on the tents and rocks to get over the guards"
          : newOne
            ? level === 2
              ? "From here on, the road is different every time"
              : null
            : ahead
              ? news[ahead]
              : herod
                ? "Jump over one spear. Duck under three."
                : null;

  if (goingHome) return <MagiHome next={next} onExit={onExit} onAgain={() => onAgain(next ?? level)} />;

  return (
    // Clipped, or the glow around the card lets the whole screen slide sideways on a phone.
    <div className="absolute inset-0 select-none overflow-clip bg-[#040817] [--ring:46_100%_88%] duration-500 animate-in fade-in" onClick={(e) => e.stopPropagation()}>
      <canvas ref={canvas} data-magi className="absolute inset-0 h-full w-full touch-none" onPointerDown={touched} />
      <p className="sr-only" role="status">
        {men === 1 ? "1 wise man left" : `${men} wise men left`}
      </p>

      {phase === "walking" && !choosing && (
        <div className="pointer-events-none absolute inset-x-0 top-[44%] px-6 [@media(max-height:500px)]:top-[12%] text-center" style={{ textShadow: "0 1px 12px #040817" }}>
          <p key={`${level} ${leg}`} className={cn("magi-title text-balance font-cinzel text-2xl sm:text-3xl", played && "invisible")}>
            {leg === 0 && <span className="mb-1 block text-base text-[#E8D9AE] sm:text-lg">Level {level}</span>}
            {leg === 0 ? LEVELS[level - 1] : LEGS[leg].name}
          </p>
          {hint && (
            <p key={hint} className="mt-3 text-balance text-base text-[#E8D9AE] duration-500 animate-in fade-in">
              {hint}
            </p>
          )}
        </div>
      )}

      {phase === "walking" && played && (
        <div
          key={played.at}
          className="pointer-events-none absolute inset-x-0 top-[9%] flex justify-center duration-300 animate-in fade-in zoom-in-75 [@media(max-height:500px)]:top-2"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={CARDS[played.card].src}
            alt={CARDS[played.card].name}
            className="h-[min(27dvh,230px)] rounded-[4.5%/3.2%] shadow-[0_0_50px_6px_rgb(255_226_160/0.4)]"
            style={{ aspectRatio: CARD_IMAGE_ASPECT_RATIO }}
          />
        </div>
      )}

      {phase === "walking" && hand.length > 0 && (
        <div className="absolute inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-col items-center gap-2 [@media(max-height:500px)]:bottom-1.5 [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:justify-center [@media(max-height:500px)]:gap-4">
          <div className="flex justify-center gap-2.5">
            {PLACES.map((card, i) => {
              const held = hand.find((c) => c.card === card);
              if (!held) return <span key={card} aria-hidden className="h-[min(12.5dvh,96px)] min-h-16 rounded-[4.5%/3.2%] border border-dashed border-[#E8D9AE]/25" style={{ aspectRatio: CARD_IMAGE_ASPECT_RATIO }} />;
              const { id, ready } = held;
              return (
                <button
                  key={card}
                  type="button"
                  tabIndex={-1}
                  aria-label={`Play ${CARDS[card].name}`}
                  aria-disabled={!ready}
                  onPointerDown={() => playCard(game.current, id)}
                  className={cn(
                    "relative h-[min(12.5dvh,96px)] min-h-16 touch-none rounded-[4.5%/3.2%] outline outline-2 transition duration-200 animate-in slide-in-from-bottom-8",
                    ready ? "outline-[#FFE9B8]" : "opacity-45 outline-transparent",
                  )}
                  style={{ aspectRatio: CARD_IMAGE_ASPECT_RATIO }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={CARDS[card].src} alt="" draggable={false} className="h-full w-full rounded-[4.5%/3.2%]" />
                  <kbd className="absolute -right-1.5 -top-1.5 hidden h-5 w-5 items-center justify-center rounded bg-[#FFF1C4] font-sans text-xs font-semibold text-[#0A1230] [@media(hover:hover)]:flex">
                    {i + 1}
                  </kbd>
                </button>
              );
            })}
          </div>
          {!everPlayed && <p className="pointer-events-none text-sm text-[#E8D9AE]">{hand.some((c) => c.ready) ? "Play it now" : "Save it for a guard"}</p>}
        </div>
      )}

      {phase === "walking" && stones > 0 && (
        <StoneButton stones={stones} onThrow={toss} />
      )}

      {phase === "lost" && (
        <Panel>
          <h2 className="font-cinzel text-2xl sm:text-3xl">Game over</h2>
          <p className="mt-2 text-base text-[#E8D9AE]">You lost all three wise men on level {level}.</p>
          <Settled>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button type="button" autoFocus className={MAIN} onClick={retry}>
                Try again
              </button>
              <button type="button" className={QUIET} onClick={choose}>
                Levels
              </button>
              <button type="button" className={QUIET} onClick={onExit}>
                Quit
              </button>
            </div>
            <EarnedLine {...earned} />
          </Settled>
        </Panel>
      )}

      {allGiven && !prize && (
        <Panel onPointerDown={(e) => !(e.target as Element).closest("button") && touched(e)}>
          <h2 className="font-cinzel text-2xl sm:text-3xl">Level {level} complete</h2>
          <p className="mt-2 text-base text-[#E8D9AE]">{came}</p>
          <Settled className="mt-6">
            {wayOn}
            <EarnedLine {...earned} />
          </Settled>
        </Panel>
      )}

      {allGiven && prize && (
        <Panel dark={uncovered} onPointerDown={(e) => !(e.target as Element).closest("button") && touched(e)}>
          <div className="flex flex-col items-center gap-5 [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:gap-8">
            <button
              type="button"
              autoFocus
              disabled={uncovered}
              aria-label={uncovered ? card.name : "Uncover the card"}
              onClick={() => {
                setUncovered(true);
                play("win");
              }}
              className={cn(
                "relative h-[min(50dvh,400px,calc(100dvh-22rem))] shrink-0 rounded-[4.5%] [perspective:1200px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFF1C4] [@media(max-width:340px)]:h-[calc(100dvh-25rem)] [@media(max-height:500px)]:h-[78dvh]",
                !uncovered && "magi-waiting",
              )}
              style={{ aspectRatio: CARD_IMAGE_ASPECT_RATIO }}
            >
              <span
                aria-hidden
                className="pointer-events-none absolute -inset-[45%] rounded-full transition-opacity duration-1000"
                style={{ opacity: uncovered ? 1 : 0.45, background: "radial-gradient(closest-side, rgb(255 236 180 / 0.85), rgb(255 214 150 / 0.3) 55%, transparent)" }}
              />
              <span
                className="absolute inset-0 transition-transform duration-1000 [transform-style:preserve-3d] motion-reduce:transition-none"
                style={{ transform: uncovered ? "rotateY(180deg)" : "none" }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/gameplay/cardback.webp" alt="" draggable={false} className="absolute inset-0 h-full w-full rounded-[4.5%] [backface-visibility:hidden]" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={card.src}
                  alt=""
                  draggable={false}
                  className="absolute inset-0 h-full w-full rounded-[4.5%] [backface-visibility:hidden] [transform:rotateY(180deg)]"
                />
              </span>
            </button>
            {uncovered ? (
              <Settled after={1200} className="max-w-md delay-700 duration-1000 animate-in fade-in fill-mode-both">
                <h2 className="mb-3 font-cinzel text-xl sm:text-2xl">{next ? `Level ${level} complete` : "You finished every level!"}</h2>
                {next ? (
                  <p className="text-base text-[#E8D9AE]">{card.name}</p>
                ) : (
                  <>
                    <blockquote className="text-balance font-cinzel text-base leading-snug sm:text-lg">
                      When they had opened their treasures, they presented unto him gifts; gold, and frankincense, and myrrh.
                    </blockquote>
                    <p className="mt-2 text-sm text-[#E8D9AE]">Matthew 2:11</p>
                  </>
                )}
                <div className="mt-4">{wayOn}</div>
                <EarnedLine {...earned} />
              </Settled>
            ) : (
              <div>
                <h2 className="text-balance font-cinzel text-xl sm:text-2xl">{came}</h2>
                <p className="mt-2 text-base text-[#E8D9AE]">{say("Tap", "Click")} the card to flip it over</p>
              </div>
            )}
          </div>
        </Panel>
      )}

      {choosing && <LevelPicker level={level} reached={reached} onPick={go} onClose={() => setChoosing(false)} />}

      <EarnedNotice {...earned} end={phase !== "walking"} panel={phase === "lost" || allGiven} />
      {phase === "walking" && !choosing && (
        <button
          type="button"
          aria-label={`Level ${level}. Choose a level`}
          onClick={(e) => {
            e.currentTarget.blur();
            choose();
          }}
          className="absolute right-[6.25rem] top-3 h-11 rounded-md px-2 text-sm font-medium text-[#E8D9AE] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#E8D9AE]"
        >
          Level {level}
        </button>
      )}
      <SoundButton />
      <button
        type="button"
        aria-label="Quit"
        onClick={onExit}
        className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-md text-[#E8D9AE] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-[#E8D9AE]"
      >
        <IoClose size={24} />
      </button>

      <style>{`
        .magi-title { animation: magi-title 3.4s ease-out both; }
        @keyframes magi-title { 0% { opacity: 0 } 15%, 70% { opacity: 1 } 100% { opacity: 0 } }
        @media (prefers-reduced-motion: no-preference) {
          .magi-waiting { animation: magi-waiting 2.4s ease-in-out infinite; }
          @keyframes magi-waiting { 0%, 70%, 100% { transform: rotate(0) } 76%, 88% { transform: rotate(-1.6deg) } 82%, 94% { transform: rotate(1.6deg) } }
        }
      `}</style>
    </div>
  );
}
