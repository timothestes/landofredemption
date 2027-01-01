'use client';

// A game against the computer, on the online play table itself.
//
// The table (MultiplayerCanvas) is the one two people play on. Its rows come
// from the rules engine through LocalConnection, and what it lets the person
// do comes from the engine's list of legal moves, through the same gate the
// lessons use. This file adds one thing on top: a panel that says what the
// computer just did and what is being asked.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CardPreviewProvider, useCardPreview } from '@/app/goldfish/state/CardPreviewContext';
import type { CardMark } from '@/app/shared/components/GameCardNode';
import { useFollowed, sameRects } from '@/app/learn/components/LessonHighlight';
import { CardReaderOverlay } from '@/app/play/components/CardReaderOverlay';
import MultiplayerCanvas from '@/app/play/components/MultiplayerCanvas';
import { PregameCeremonyOverlay } from '@/app/play/components/PregameScreen';
import RightPanel from '@/app/play/components/RightPanel';
import { RotateDevicePrompt } from '@/app/play/components/RotateDevicePrompt';
import TurnIndicator from '@/app/play/components/TurnIndicator';
import { SpreadHandProvider } from '@/app/play/contexts/SpreadHandContext';
import { useGameState } from '@/app/play/hooks/useGameState';
import { useMultiplayerImagePreloader } from '@/app/play/hooks/useMultiplayerImagePreloader';
import type { LessonCanvasHandle } from '@/app/play/lesson/lessonCanvasHandle';
import type { LessonDenied, LessonGate } from '@/app/play/lesson/lessonGate';
import { isCompactTouchViewport, shouldGateForPortrait } from '@/app/play/lib/orientationGate';
import { SpacetimeProvider } from '@/app/play/lib/spacetimedb-provider';
import { cardInstanceToGameCard } from '@/app/play/utils/cardAdapter';
import { GameToastContainer, showGameToast } from '@/app/shared/components/GameToast';
import { ZoneBrowseModal } from '@/app/shared/components/ZoneBrowseModal';
import { ModalGameProvider, type ModalGameActions } from '@/app/shared/contexts/ModalGameContext';
import { useChatScale } from '@/app/shared/hooks/useChatScale';
import { useGameBackground } from '@/app/shared/hooks/useGameBackground';
import { useInputMode } from '@/app/shared/hooks/useInputMode';
import type { GameCard } from '@/app/shared/types/gameCard';
import { getCardImageUrl } from '@/app/shared/utils/cardImageUrl';
import { newGame } from '@/lib/aiGames/replay';
import { STARTER_CARDS } from '@/lib/battleRules/cards';
import { chooseMove } from '@/lib/battleRules/ai';
import { defOf, isCharacter, numbersOf, type Card, type Player } from '@/lib/battleRules/engine';
import { soulsRescuedBy, SOULS_TO_WIN, type GameState } from '@/lib/battleRules/game';
import { askFor, attackers, buttonLabel, explain, furtherLabel, hits, menuLabel, questionFor, result, stepAfter, whyNot, type Choice } from './choices';
import { CardFlights, useCardFlights, type Dropped } from './CardFlights';
import { CardMenu } from './CardMenu';
import { GameOver } from './GameOver';
import { GamePanel, PANEL_Z, PanelContent, panelInView, type PanelButton, type PanelContentProps } from './GamePanel';
import { ReportButton, ReportProblem } from './ReportProblem';
import { LocalConnection } from './localTable';
import { advanceTable, needsTime, settle, type Table } from './offers';
import { saveGame, type Level } from './savedGame';
import { finishGame } from './finishedGame';
import {
  cardOfRow, cardRows, cardsIn, gameRow, GAME_ID, logRows, playerRows, retell, negatedNote, negaters, rowId, seatRows, newsOf, holdFor,
  REVEAL_MS, type Pending, type Reveal, type Seen, type Spot,
} from './tableRows';

const ME: Player = 0;
const AI: Player = 1;

/** A moment to see where a card landed before the computer moves another. */
const AFTER_LANDING_MS = 350;
/** How long the last card of a battle lies there before the battle ends. */
const LAST_PLAY_MS = 1500;
/** The least time to reach for a Dominant in a battle before the computer moves. */
const REACH_MS = 3000;

const IMAGE_URLS = STARTER_CARDS.map((c) => getCardImageUrl(c.imgFile));
/** Drawn on the table, so they are picked there. Everything else is picked from a window. */
const onTable = (c: Card) =>
  c.zone === 'territory' || c.zone === 'battle' || c.zone === 'played' || c.zone === 'bondage' || (c.owner === ME && (c.zone === 'hand' || c.zone === 'pile'));

interface AiTableProps {
  id: string;
  deck: 'K' | 'L';
  seed: number;
  level: Level;
  /** A game to go on with. */
  table?: Table;
  /** The same deck again. */
  onAgain: () => void;
  onSwitch: () => void;
  /** The same deck at the other level. */
  onLevel: () => void;
}

export default function AiTable(props: AiTableProps) {
  const [conn] = useState(() => {
    const c = new LocalConnection();
    c.commit({ player: playerRows(ME), ...seatRows(ME) });
    return c;
  });
  const [builder] = useState(() => conn.builder(`ai-${props.seed}`));
  return (
    <SpacetimeProvider connectionBuilder={builder}>
      <CardPreviewProvider storageKey="multiplayer-loupe-visible" defaultVisible>
        <SpreadHandProvider>
          <Game conn={conn} {...props} />
        </SpreadHandProvider>
      </CardPreviewProvider>
    </SpacetimeProvider>
  );
}

/** The computer gives up the Lost Soul that wins the person the game. */
const nextSoulWins = (s: GameState) => s.decision?.kind === 'surrender' && s.decision.player === AI && soulsRescuedBy(s, ME) === SOULS_TO_WIN - 1;

/** The person's own characters, fighting for the computer. */
const borrowed = (s: GameState) => s.cards.filter((c) => c.zone === 'battle' && c.owner === ME && c.side === AI && isCharacter(c));

/** What just happened: the last lines of the log, and the card they are about. */
interface News { lines: string[]; card?: { name: string; img: string }; ringed: number[]; until: number; /** A battle just ended: every line tells why. */ ended?: boolean }

/** Where these cards are on screen, followed as they move, as much of them as their zone shows. */
function useCardRects(canvas: LessonCanvasHandle | null, s: GameState, cards: number[]) {
  return useFollowed(canvas, () => cards.flatMap((id) => {
    const r = canvas?.getCardRect(rowId(id));
    if (!r) return [];
    const { zone, side } = s.cards[id];
    // A battle squeezes the territories, and covers the cards at their edge.
    const z = zone === 'territory' ? canvas?.getZoneRect('territory', side) : null;
    const top = Math.max(r.y, z?.y ?? r.y);
    const bottom = Math.min(r.y + r.height, z ? z.y + z.height : Infinity);
    return bottom - top < 6 ? [] : [{ left: r.x, top, width: r.width, height: bottom - top }];
  }), sameRects, true);
}

/** Cards opened only to look at. `by` is the card whose ability shows them. */
interface Looking { title: string; cards: number[]; by?: number }

/** What an ability in these lines of the log lets the person look at. */
function lookIn(s: GameState, lines: string[]): Looking | null {
  const lets = ` lets ${s.names[ME].replace(/^The/, 'the')} look at`;
  const line = lines.find((l) => l.includes(lets));
  if (!line) return null;
  const zone = line.includes('Reserve') ? 'reserve' : 'hand';
  return {
    title: `The computer’s ${zone === 'hand' ? 'hand' : 'Reserve'}`,
    cards: s.cards.filter((c) => c.owner === AI && c.zone === zone).map((c) => c.id),
    by: s.cards.find((c) => c.owner === ME && line.startsWith(c.name + lets))?.id,
  };
}

/** The card whose ability is asking, as the panel tells it. */
function asker(s: GameState, id: number): NonNullable<PanelContentProps['about']> {
  const def = defOf(s.cards[id]);
  // Lost Souls are told apart by their nickname; the verse is on the card.
  const name = def.name.replace(/ \[.*\]$/, '');
  return { source: s.cards[id].owner === ME ? name : `The computer’s ${name}`, card: { name: def.name, img: def.imgFile }, text: def.text };
}

const NO_ACTIONS: ModalGameActions = {
  moveCard() {}, moveCardsBatch() {}, moveCardToTopOfDeck() {}, moveCardToBottomOfDeck() {}, shuffleDeck() {}, shuffleCardIntoDeck() {},
};

function Game({ conn, id: gameId, deck, seed, level, table: saved, onAgain, onSwitch, onLevel }: AiTableProps & { conn: LocalConnection }) {
  const router = useRouter();
  const [table, setTable] = useState<Table>(() => saved ?? settle(newGame(deck, seed), ME));
  /** What a move leads to, while the table still shows a step on the way there. */
  const [after, setAfter] = useState<{ table: Table; ending: boolean } | null>(null);
  const s = table.state;
  const rolling = s.decision?.kind === 'first';
  useEffect(() => saveGame({ id: gameId, deck, seed, level, table: { ...(after?.table ?? table), steps: undefined } }), [gameId, deck, seed, level, table, after]);
  useEffect(() => {
    if (s.game.stage === 'over') finishGame({ id: gameId, deck, seed, level }, s, ME);
  }, [s, gameId, deck, seed, level]);
  const [picked, setPicked] = useState<number[]>([]);
  const [pending, setPending] = useState<Pending | null>(null);
  const [territory, setTerritory] = useState<ReadonlyMap<number, Spot>>(new Map());
  /** The card whose menu is open, and what it can do. */
  const [menu, setMenu] = useState<{ card: number; choices: Choice[] } | null>(null);
  const [canvas, setCanvas] = useState<LessonCanvasHandle | null>(null);
  const [windowOpen, setWindowOpen] = useState(true);
  /** Cards that lie on each other, opened side by side to read or pick one. */
  const [spread, setSpread] = useState<'stacked' | 'battle' | false>(false);
  /** A pile or a hand opened only to look at. */
  const [toLookAt, setLooking] = useState<Looking | null>(null);
  /** The card under the pointer, or last touched. */
  const [hovered, setHovered] = useState<number | null>(null);
  const [reading, setReading] = useState<GameCard | null>(null);
  /** The card being dragged. */
  const [dragged, setDragged] = useState<string | null>(null);
  /** The game is over but the table is still in view: at first, and when the person asks for it. */
  const [left, setLeft] = useState(true);
  const [failed, setFailed] = useState(false);
  const [reporting, setReporting] = useState(false);
  /** The battle is open for a Hero to be dropped in it. */
  const [opened, setOpened] = useState(false);
  const [news, setNews] = useState<News>(() => (saved
    ? { lines: s.log.slice(-2).map((l) => retell(l.trim(), s.names, ME)), ringed: [], until: 0 }
    : { lines: [], ringed: [], until: 0 }));
  const [begun, setBegun] = useState(!!saved);
  const seen = useRef<Seen[]>([]);
  /** What the computer takes in the open lies face up in its hand for a moment. */
  const reveals = useRef(new Map<number, Reveal>());
  const revealedTo = useRef(s.clock);
  const { flights, depart, land, poses } = useCardFlights(canvas, ME);
  /** The card just dropped, until the table is drawn again. */
  const dropped = useRef<Dropped | null>(null);
  /** What a move leads to is shown once its cards have landed. */
  const landed = flights.length === 0;
  const looking = landed ? toLookAt : null;
  /** The cards stamped as negated on the table. */
  const stamped = useRef<ReadonlySet<number>>(new Set());
  /** The game the table shows now, and when its last card in the air lands. */
  const onDisplay = useRef(s);
  const landedAt = useRef(0);
  const { previewCard, setPreviewCard, isLoupeVisible } = useCardPreview();
  const isTouch = useInputMode() === 'touch';

  // The preview says which card did the negating.
  useEffect(() => {
    if (previewCard?.notes !== 'Negated') return;
    const card = s.cards.find((c) => c.negated && onTable(c) && defOf(c).imgFile === previewCard.cardImgFile);
    const notes = card && negatedNote(s, card.id);
    if (notes && notes !== 'Negated') setPreviewCard({ ...previewCard, notes });
  }, [previewCard, s, setPreviewCard]);

  // ─── Making a move ──────────────────────────────────────────────────

  const show = useCallback((next: Table, cards: number[] = [], before?: News) => {
    const was = seen.current.length;
    const fresh = next.state.log.slice(was);
    if (fresh.length > 0) {
      const named = cards.length > 0 ? [defOf(next.state.cards[cards[0]])].map((d) => ({ name: d.name, img: d.imgFile })) : [];
      // A card the log does not name stays secret (one put face down).
      const inLog = fresh.flatMap(cardsIn);
      // The card that negates or removes others is the one to read, not the card it is done to.
      const card = (/ (negates|discards|underdecks|bounces|shuffles|withdraws) /.test(fresh[0]) ? undefined : named.find((c) => inLog.some((x) => x.name === c.name))) ?? inLog[0];
      const lines = newsOf(next.state.log, was, next.state.names, ME, borrowed(next.state).map((c) => c.name));
      setNews({
        lines: [...(before?.lines ?? []), ...lines],
        ended: !!before,
        card: before?.card ?? card,
        ringed: cards,
        until: Date.now() + holdFor(lines.slice(isTouch ? -2 : -4)),
      });
      // The card is held up to be read, as a person would.
      if (card) setPreviewCard({ cardName: card.name, cardImgFile: card.img });
      const look = lookIn(next.state, fresh);
      if (look) setLooking(look);
    }
    setPicked([]);
    setPending(null);
    setMenu(null);
    setWindowOpen(true);
    setSpread(false);
    setOpened(false);
    // A finger leaves no pointer behind: the card touched last is not looked at any more.
    if (isTouch) setHovered(null);
    setTable(next);
  }, [setPreviewCard, isTouch]);

  /** A move that sets off others is shown step by step, and the last card of a battle before how the battle ended. */
  const go = useCallback(({ steps: [step, ...later] = [], ...next }: Table, cards: number[] = [], before?: News) => {
    // A win is told right away.
    if (!step || next.state.game.winner === ME || nextSoulWins(next.state)) {
      setAfter(null);
      return show(next, cards, before);
    }
    setAfter({ table: { ...next, steps: later }, ending: step.ending });
    show({ state: { ...step.state, decision: undefined, tasks: [] }, autoPass: next.autoPass, stops: next.stops }, cards, before);
  }, [show]);
  useEffect(() => {
    if (!after) return;
    // Nothing moved: a pass, which needs no time to be seen.
    const wait = Math.max(500, landedAt.current - Date.now() + LAST_PLAY_MS, after.ending ? 0 : until.current - Date.now());
    const timer = setTimeout(() => go(after.table, [], after.ending ? lastNews.current : undefined), wait);
    return () => clearTimeout(timer);
  }, [after, go]);

  // The computer's move.
  const lastNews = useRef(news);
  lastNews.current = news;
  const until = useRef(0);
  until.current = news.until;
  /** The person has picked up or clicked a Dominant, or is reading a card before they do: the computer waits. */
  const deciding = s.decision?.player === AI && !!table.held && (dragged !== null || menu !== null || picked.length > 0 || reading !== null);
  /** Since when their Dominant can be played. */
  const heldSince = useRef(0);
  useEffect(() => {
    heldSince.current = Date.now();
  }, [table.held]);
  useEffect(() => {
    if (rolling || !s.decision || s.decision.player !== AI || toLookAt || table.stopped || failed || deciding) return;
    const { decision } = s;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Nothing to think about, and a win is not kept waiting.
    if (nextSoulWins(s)) {
      timer = setTimeout(() => go(advanceTable(table, 0, ME), decision.options[0].cards));
      return () => clearTimeout(timer);
    }
    const worker = new Worker(new URL('./ai.worker.ts', import.meta.url));
    worker.onmessage = ({ data: index }: MessageEvent<number>) => {
      timer = setTimeout(
        () => go(advanceTable(table, index, ME), decision.options[index].cards),
        // Turning a Dominant down is nothing to watch.
        decision.kind === 'dominant' && index === decision.options.length - 1 ? 0 : Math.max(0, until.current - Date.now(), landedAt.current + AFTER_LANDING_MS - Date.now(), needsTime(table) ? heldSince.current + REACH_MS - Date.now() : 0),
      );
    };
    worker.onerror = () => setFailed(true);
    worker.postMessage({ state: { ...s, log: [] }, level });
    return () => {
      worker.terminate();
      clearTimeout(timer);
    };
  }, [rolling, s, table, go, toLookAt, level, failed, deciding]);

  // How the battle was lost is seen before a Lost Soul has to be chosen.
  const [endSeen, setEndSeen] = useState<GameState | null>(null);
  useEffect(() => {
    if (s.decision?.kind !== 'surrender' || s.decision.player !== ME) return;
    const timer = setTimeout(() => setEndSeen(s), Math.max(0, landedAt.current - Date.now()) + 1600);
    return () => clearTimeout(timer);
  }, [s]);

  // The last play is seen before the result covers it. After a win the result waits until it is asked for.
  useEffect(() => {
    if (s.game.stage !== 'over' || s.game.winner === ME) return;
    const timer = setTimeout(() => setLeft(false), Math.max(2500, landedAt.current - Date.now() + 600));
    return () => clearTimeout(timer);
  }, [s]);

  // ─── The question, one card at a time ───────────────────────────────

  /** An ability, or a battle, asks them something. Their own free choices do not wait: that would only slow them down. */
  const held = !landed && s.decision?.player === ME && s.decision.kind !== 'turn' && s.decision.kind !== 'attack';
  const question = useMemo(() => (held ? null : questionFor(table, ME)), [table, held]);
  const mine = question !== null && !question.waiting;
  const step = useMemo(() => (question ? stepAfter(question.choices, picked) : { cards: [], ready: [] }), [question, picked]);
  const play = useCallback((c: Choice) => {
    // Lost Souls asking something as they are drawn is not a move yet.
    if (s.game.stage !== 'draw') setBegun(true);
    go(c.play(), c.cards);
  }, [s, go]);

  const back = useCallback(() => {
    setPicked([]);
    setPending(null);
    setMenu(null);
    setWindowOpen(true);
    setSpread(false);
  }, []);
  const closeMenu = useCallback(() => {
    setMenu(null);
    setPending(null);
  }, []);

  /** A card is clicked: straight to the next card when that is all there is to it, else its menu. */
  const pick = useCallback((id: number, before: number[], choices: Choice[]) => {
    const path = [...before, id];
    setPicked(before);
    const next = stepAfter(choices, path);
    // Aimed at the computer's card, and nothing else to say: done. Their own card is asked about first.
    if (next.ready.length === 1 && next.cards.length === 0 && s.cards[id].owner === AI && !isTouch) return play(next.ready[0]);
    if (next.ready.length > 0) return setMenu({ card: id, choices });
    setMenu(null);
    setSpread(false);
    setPicked(path);
  }, [s, play, isTouch]);

  /** A card in the computer's hand that still lies face up. */
  const inView = (c: Card) => {
    const reveal = reveals.current.get(c.id);
    return reveal?.movedAt === c.movedAt && Date.now() < reveal.at + REVEAL_MS;
  };
  const press = useCallback((row: string) => {
    if (held) return;
    const id = cardOfRow(row);
    const card = s.cards[id];
    if (question && step.cards.includes(id)) return pick(id, picked, question.choices);
    // Aimed at a weapon under the character carrying it.
    const carried = step.cards.filter((x) => s.cards[x].equippedTo === id && s.cards[x].zone === 'territory');
    if (question && carried.length === 1) return pick(carried[0], picked, question.choices);
    if (carried.length > 1) return setSpread('stacked');
    if (picked.includes(id)) return back();
    if (question && stepAfter(question.choices, []).cards.includes(id)) {
      setPending(null);
      return pick(id, [], question.choices);
    }
    const why = picked.length > 0 ? 'Choose one of the bright cards, or go back' : whyNot(s, ME, id);
    if (!isTouch) {
      if (why) showGameToast(why);
      return;
    }
    // A finger has no other way to read a card, so it opens whether it can be used or not.
    const r = cardRows(s, new Map()).find((x) => x.id === rowId(id));
    if (r && !(card.zone === 'pile' && card.owner === AI) && !(card.zone === 'hand' && card.owner === AI && !inView(card))) {
      const notes = [...(why ? [`${why}.`] : []), ...(r.notes ? [negatedNote(s, id)] : [])].join('\n');
      setReading(cardInstanceToGameCard({ ...r, notes }, [], card.owner === ME ? 'player1' : 'player2'));
    }
  }, [s, step, picked, question, back, pick, isTouch, held]);

  const drop = useCallback((id: number, zone: string, posX: string, posY: string) => {
    if (!question) return;
    const fits = [...question.choices, ...question.quiet].filter((c) => c.cards[0] === id && (c.to as string[]).includes(zone));
    if (fits.length === 0) return;
    const pose = canvas?.getDropPose(rowId(id));
    dropped.current = pose ? { card: id, pose } : null;
    // It lies there until the territory is laid out again.
    if (zone === 'territory' && posX) setTerritory((now) => new Map(now).set(id, { posX, posY }));
    if (fits.length === 1 && fits[0].cards.length === 1 && !fits[0].warn) return play(fits[0]);
    // More to say: it waits where it was put.
    pick(id, [], fits);
    if (zone === 'battle' || zone === 'territory') setPending({ card: id, zone, posX, posY });
  }, [question, play, pick, canvas]);

  // ─── The rows the table draws ───────────────────────────────────────

  /** Cards lying on each other in battle come apart while one of them must be picked. */
  const apart = mine && (question.source !== undefined || picked.length > 0) && step.cards.some((id) => s.cards[id].zone === 'battle');
  useLayoutEffect(() => {
    for (const c of s.cards) {
      if (c.owner === AI && c.zone === 'hand' && c.shown && c.movedAt > revealedTo.current) reveals.current.set(c.id, { at: Date.now(), movedAt: c.movedAt });
    }
    revealedTo.current = s.clock;
    let leaving = false;
    if (onDisplay.current !== s) {
      const was = onDisplay.current;
      onDisplay.current = s;
      const lasts = depart(was, s, news.ringed, (id) => inView(s.cards[id]), dropped.current);
      landedAt.current = Date.now() + lasts;
      leaving = lasts > 0;
    }
    dropped.current = null;
    if (landed && !leaving) stamped.current = new Set(s.cards.filter((c) => c.negated).map((c) => c.id));
    conn.commit({
      // While cards still fly, a Lost Soul picked would not be taken, and the window to pick one would lock.
      game: [gameRow(s, opened, endSeen === s && !held)],
      cardInstance: cardRows(s, territory, { w: canvas?.getBattleCardRelWidth() ?? 0, h: canvas?.getBattleCardRelHeight() ?? 0 }, pending, apart, reveals.current, stamped.current),
      gameAction: logRows(s, ME, seen.current),
    });
    // The cards the move was made with come with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conn, s, territory, pending, canvas, opened, apart, depart, endSeen, landed, held]);

  useEffect(() => {
    conn.onReducer = (name, args) => {
      const id = cardOfRow(args.cardInstanceId as bigint);
      if (name === 'moveCard') drop(id, String(args.toZone), String(args.posX ?? ''), String(args.posY ?? ''));
      else if (name === 'enterBattle') drop(id, 'battle', String(args.posX ?? ''), String(args.posY ?? ''));
      else if (name === 'surrenderSoul') {
        const choice = question?.choices.find((c) => c.cards[0] === id);
        if (choice) play(choice);
      }
    };
  }, [conn, drop, question, play]);

  // Both territories are laid out where the table's Organize button would put them.
  const [viewport, setViewport] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const read = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    read();
    window.addEventListener('resize', read);
    return () => window.removeEventListener('resize', read);
  }, []);
  const inTerritory = s.cards.filter((c) => c.zone === 'territory' || c.zone === 'pile').map((c) => `${c.id}${c.zone[0]}${c.equippedTo ?? ''}`).join();
  useEffect(() => {
    if (!canvas) return;
    const timer = setTimeout(() => {
      const next = new Map<number, Spot>();
      for (const seat of [ME, AI]) {
        for (const [id, at] of Object.entries(canvas.getTerritoryLayout(seat)?.positions ?? {})) next.set(cardOfRow(id), at);
      }
      setTerritory((now) => new Map([...now, ...next]));
    }, 30);
    return () => clearTimeout(timer);
  }, [canvas, inTerritory, viewport]);

  // ─── What the table allows ──────────────────────────────────────────

  const denied = useCallback((what: LessonDenied) => {
    if ((what.kind === 'zone' || what.kind === 'menu') && (what.zone === 'discard' || (what.zone === 'reserve' && what.seat === ME))) {
      const owner = what.seat === AI ? AI : ME;
      const cards = s.cards.filter((c) => c.zone === what.zone && c.owner === owner).sort((a, b) => b.movedAt - a.movedAt);
      setLooking({
        title: `${owner === ME ? 'Your' : 'The computer’s'} ${what.zone === 'discard' ? 'discard pile' : 'Reserve'} (${cards.length})`,
        cards: cards.map((c) => c.id),
      });
    } else if (what.zone === 'deck' && what.kind !== 'drop') {
      showGameToast('Nobody draws by hand: 3 cards come at the start of each turn');
    } else if (what.kind === 'drop' && (what.zone === 'territory' || what.zone === 'land-of-bondage') && what.seat === AI && question?.choices.some((c) => String(rowId(c.cards[0] ?? -1)) === what.cardId && c.to.includes('battle'))) {
      // Sent over the line at the other side, or at a Lost Soul, is an attack too.
      drop(cardOfRow(what.cardId!), 'battle', '', '');
    } else if (what.kind === 'card' || what.kind === 'drop') {
      const id = cardOfRow(what.cardId ?? '0');
      const why = question?.choices.some((c) => c.cards[0] === id) ? (question.choices.some((c) => c.cards[0] === id && c.to.length > 0) ? 'This card can’t go there' : 'Click this card to choose it') : s.cards[id] && whyNot(s, ME, id);
      if (why) showGameToast(why);
    }
  }, [s, question, drop]);

  const inputMode = useInputMode();
  const compact = isCompactTouchViewport(viewport.w, viewport.h, inputMode);
  /** One of these cards must be picked, for an ability or to finish a move. */
  const choosing = mine && (question.source !== undefined || s.decision?.kind === 'choice' || picked.length > 0) && step.cards.length > 0;
  // The person's Land of Bondage and hand, as they lie on screen, and as they do when a phone is not zoomed in. A battle
  // moves the row down a little: the panel stays where it was, but on a phone it goes along, to keep off the battle.
  const [lob, hand, wholeLob, wholeHand] = useFollowed(canvas, () => [true, false].flatMap((zoomed) => [compact ? 'land-of-bondage' : 'resting-land-of-bondage', 'hand'].flatMap((zone) => {
    const r = canvas?.getZoneRect(zone, ME, zoomed);
    return r ? [{ left: r.x, top: r.y, width: r.width, height: r.height }] : [];
  })), sameRects);
  const { row: souls, place } = useMemo(() => {
    const seen = (row: typeof lob, h: typeof hand) => ({ row, center: h.left + h.width / 2 });
    return wholeHand ? panelInView(seen(lob, hand), seen(wholeLob, wholeHand), compact, viewport) : { row: undefined, place: undefined };
  }, [lob, hand, wholeLob, wholeHand, compact, viewport]);
  /** The Lost Souls keep to the part of the row beside the panel. */
  const soulsRoom = souls && place ? (place.left - 8 - souls.left) / souls.width : undefined;
  const gate = useMemo((): LessonGate => {
    const drags = question && picked.length === 0 ? [...question.choices, ...question.quiet].filter((c) => c.cards.length > 0 && c.to.length > 0) : [];
    const surrender = s.decision?.kind === 'surrender' && s.decision.player === ME;
    const bothFell = s.outcome?.winner === 'mutual destruction';
    const banner = after ? (after.ending ? 'The battle is decided' : ' ') : held ? ' ' : !mine ? (s.decision?.kind === 'surrender' ? `${bothFell ? 'Both sides lost, but you still rescue a Lost Soul' : 'You won'}. The computer chooses ${bothFell ? 'which' : 'a Lost Soul to give up'}` : deciding ? 'The computer waits for you' : 'The computer is deciding')
      : question.source === undefined && s.decision?.kind !== 'choice' ? question.about
        : (step.cards.length > 0 && askFor(s, question.choices, picked).replace(/\.$/, '')) || (question.source !== undefined ? ' ' : question.about);
    return {
      moves: drags.map((c) => ({ cardId: String(rowId(c.cards[0])), to: c.to.map((zone) => ({ zone, seat: ME })) })),
      controls: surrender ? ['soul-chooser'] : [],
      soulReason: surrender && bothFell ? 'Both sides lost, but the computer still rescues a Lost Soul.' : undefined,
      souls: surrender ? s.decision!.options.map((o) => String(rowId(o.cards[0]))) : undefined,
      onCardPress: press,
      onCardDrag: setDragged,
      onCardHover: (row) => { if (row || !isTouch) setHovered(row ? cardOfRow(row) : null); },
      rulesEndBattles: true,
      narrowLabels: true,
      uprightCards: true,
      soulsRoom,
      // On a phone the words would lie on the cards, so the panel says them. A space keeps the table's own words away.
      battleBanner: opened ? 'Put a Hero here to attack' : s.game.stage === 'battle' && !surrender ? (compact ? ' ' : banner) : undefined,
      battleBannerPicks: mine && !opened && !after && !held && step.cards.length > 0 && (question.source !== undefined || s.decision?.kind === 'choice' || picked.length > 0),
      onDenied: denied,
    };
  }, [question, mine, picked, step, s, press, denied, opened, isTouch, compact, after, held, soulsRoom, deciding]);

  // ─── Windows of cards ───────────────────────────────────────────────

  const surrendering = s.decision?.kind === 'surrender' && s.decision.player === ME;
  const boardCards = step.cards.filter((id) => onTable(s.cards[id]));
  /** Hard to hit on the table: a weapon under its carrier. */
  const carriedAway = (id: number) => s.cards[id].zone === 'territory' && s.cards[id].equippedTo !== undefined;
  const stacked = boardCards.filter(carriedAway);
  const total = (side: Player) => { const n = numbersOf(s, side); return `${n.strength}/${n.toughness}`; };
  /** On a phone, a battle this big leaves only a strip of each card to see. */
  const crowded = compact && [ME, AI].some((side) => s.cards.filter((c) => c.zone === 'battle' && c.side === side).length > 5);
  const inBattle = s.cards.filter((c) => c.zone === 'battle')
    .sort((a, b) => Number(step.cards.includes(b.id)) - Number(step.cards.includes(a.id)) || a.side - b.side || a.movedAt - b.movedAt).map((c) => c.id);
  const windowCards = spread === 'battle' ? inBattle : spread ? stacked : step.cards.filter((id) => !onTable(s.cards[id]));
  const auto = boardCards.length === 0;
  const look = s.decision?.player === ME ? s.decision.options[0].then.find((t) => t.t === 'top') : undefined;
  const alsoSeen = look?.t === 'top' && picked.length === 0 && !spread ? s.decks[ME].slice(0, look.look).filter((id) => !step.cards.includes(id)) : [];
  const browse = useMemo(() => {
    const ids = looking?.cards ?? [...windowCards, ...alsoSeen];
    const rows = new Map(cardRows(s, new Map()).map((r) => [cardOfRow(r.id), r]));
    return { zones: { deck: ids.map((id) => cardInstanceToGameCard(rows.get(id)!, [], (spread === 'battle' ? s.cards[id].side : s.cards[id].owner) === ME ? 'player1' as const : 'player2' as const)) }, actions: NO_ACTIONS };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, looking, spread, windowCards.join(), alsoSeen.join()]);
  const places = [...new Set([...windowCards, ...alsoSeen].map((id) => {
    const c = s.cards[id];
    if (c.zone === 'territory') return `${c.owner === ME ? 'your' : 'the computer’s'} territory`;
    return `${c.owner === ME ? 'your' : 'the computer’s'} ${c.zone === 'reserve' ? 'Reserve' : c.zone === 'discard' ? 'discard pile' : 'deck'}`;
  }))].join(' and ');
  const asking = !looking && windowCards.length + alsoSeen.length > 0 && (spread || windowOpen !== !auto);

  // ─── The panel ──────────────────────────────────────────────────────

  const over = s.game.stage === 'over';
  /** Before the battle: the Heroes who can start it. */
  const skip = question?.choices.find((c) => c.label === 'Skip the battle');
  const canAttack = question && skip ? attackers(s, question.choices) : [];
  const buttons: PanelButton[] = [];
  let ask = '';
  if (over) {
    ask = result(s, ME).title;
    buttons.push({ label: 'What next?', main: true, onClick: () => setLeft(false) });
  } else if (failed) {
    // Most often its script could not be fetched: the connection was gone for a moment.
    ask = 'The computer stopped. Check your connection, then try again.';
    buttons.push({ label: 'Try again', main: true, onClick: () => setFailed(false) }, { label: 'New game', onClick: onAgain });
  } else if (question && !surrendering && (mine || picked.length > 0)) {
    ask = picked.length === 0 ? question.ask || askFor(s, question.choices, picked) : askFor(s, question.choices, picked);
    if (canAttack.length > 0 && picked.length === 0) {
      if (opened) ask = 'Put a Hero into battle to attack.';
      buttons.push(opened ? { label: 'Back', onClick: () => setOpened(false) } : { label: 'Go to battle', main: true, onClick: () => setOpened(true) });
    }
    if (windowCards.length + alsoSeen.length > 0 && !asking) {
      buttons.push({ label: `Look through ${places}`, onClick: () => setWindowOpen(auto) });
    }
    else if (!asking && stacked.length > 0) {
      buttons.push({ label: 'Show stacked cards', onClick: () => setSpread('stacked') });
    }
    const only = step.ready.length + buttons.length === 1 && step.cards.length === 0;
    for (const c of step.ready) buttons.push({ label: buttonLabel(c.label), main: only, onClick: () => play(c) });
    if (picked.length > 0) buttons.push({ label: 'Back', onClick: back });
    if (crowded && !asking) buttons.push({ label: 'See the battle up close', zoom: true, onClick: () => setSpread('battle') });
  }
  const pickedCard = picked.length > 0 ? defOf(s.cards[picked.at(-1)!]) : undefined;

  // ─── Rings ──────────────────────────────────────────────────────────

  const covered = surrendering || asking || !!looking;
  /** With the battle open for a Hero, only those who can attack are lit. The rest can still be put down. */
  const playable = covered ? [] : opened && picked.length === 0 ? canAttack : boardCards;
  /** The card whose ability is asking, or showing cards. */
  const askerId = looking ? looking.by : mine && !over ? question?.source : undefined;
  /** What negates the card pointed at, and what that card negates. */
  const negating = hovered === null ? [] : negaters(s, hovered);
  const negated = hovered === null ? [] : s.cards.filter((c) => onTable(c) && negaters(s, c.id).includes(hovered)).map((c) => c.id);
  const askerRects = useCardRects(canvas, s, askerId === undefined ? [] : [askerId]);
  const negatingRects = useCardRects(canvas, s, negating);
  /** Their own cards, where an ability that hits a card may also hit the computer's. */
  const strikes = covered || !choosing ? [] : boardCards.filter((id) => hits(question.choices, id));
  const ownRects = useCardRects(canvas, s, strikes.some((id) => s.cards[id].owner === AI) ? strikes.filter((id) => s.cards[id].owner === ME) : []);
  /** The computer's cards among their own, where the choice is not about hitting one. */
  const offered = covered || !choosing || strikes.length > 0 ? [] : boardCards;
  const theirRects = useCardRects(canvas, s, offered.some((id) => s.cards[id].owner === ME) ? offered.filter((id) => s.cards[id].owner === AI) : []);
  /** Already picked to band, while more may come. */
  const bandIn = s.decision?.player === ME ? s.decision.options.at(-1)!.then.find((t) => t.t === 'bandIn') : undefined;
  const joining = bandIn?.t === 'bandIn' ? bandIn.picked : [];
  const joiningRects = useCardRects(canvas, s, joining);
  /** Their own Heroes on the computer's side, once there. */
  const lent = covered ? [] : borrowed(s).map((c) => c.id).filter((id) => !strikes.includes(id) && !flights.some((f) => f.card === id));
  const lentRects = useCardRects(canvas, s, lent);
  // `edge`: at the card's left edge, clear of the Enhancements lying on it.
  const tags: { r: (typeof lentRects)[number]; text: string; edge?: boolean }[] = [...askerRects.map((r) => ({ r, text: 'Asks you' })), ...negatingRects.map((r) => ({ r, text: 'Negates it' })), ...ownRects.map((r) => ({ r, text: 'Yours' })), ...lentRects.map((r) => ({ r, text: 'Yours', edge: true })), ...joiningRects.map((r) => ({ r, text: 'Joining' })), ...theirRects.map((r) => ({ r, text: 'Computer’s' }))];
  useEffect(() => {
    if (askerId === undefined) return;
    const def = defOf(s.cards[askerId]);
    setPreviewCard({ cardName: def.name, cardImgFile: def.imgFile });
    // Only when another card starts asking: reading something else is left alone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askerId, setPreviewCard]);
  const cardMarks: Record<string, CardMark> = {};
  if (!over && !covered) {
    // Only what the person chooses from is told apart: their own cards, or all of them when a card must be picked.
    if (mine && playable.length > 0) {
      for (const c of s.cards) {
        if (choosing ? onTable(c) && c.zone !== 'bondage' : c.owner === ME && (c.zone === 'hand' || (c.zone === 'territory' && isCharacter(c)))) cardMarks[String(rowId(c.id))] = 'dim';
      }
    } else if (!mine) for (const id of news.ringed) cardMarks[String(rowId(id))] = 'news';
    // As in online games: among many, the ones in battle stand out.
    const quietFar = playable.length > 6 && playable.some((id) => s.cards[id].zone === 'battle');
    for (const id of playable) cardMarks[String(rowId(id))] = !choosing ? 'ready' : quietFar && s.cards[id].zone !== 'battle' ? 'pick-quiet' : 'pick';
    for (const id of picked) cardMarks[String(rowId(id))] = 'asking';
  }
  for (const id of [...negating, ...negated, ...(askerId === undefined ? [] : [askerId]), ...joining]) cardMarks[String(rowId(id))] = 'asking';

  for (const f of flights) cardMarks[String(rowId(f.card))] = 'flying';

  // ─── The shell, as on the online play page ──────────────────────────

  const gameState = useGameState(GAME_ID);

  // The roll for who goes first, on the screen the online game has for it. The game begins when that is done.
  const [first, setFirst] = useState<Player>();
  const chooseFirst = useCallback((seat: bigint) => setFirst(seat === 0n ? 0 : 1), []);
  const computerChoosesFirst = useCallback(() => setFirst(chooseMove(s) === 0 ? AI : ME), [s]);
  const begin = useCallback(() => {
    if (first !== undefined && s.decision) go(advanceTable(table, first === s.decision.player ? 0 : 1, ME));
  }, [first, s, table, go]);

  /** Lost Souls still on their way to be rescued. */
  const arriving = (side: Player) => flights.filter((f) => f.to === 'redeemed' && f.side === side).length;
  // What the player sees first loads first.
  const [urls] = useState(() => {
    const inView = s.cards.filter((c) => onTable(c) || c.zone === 'redeemed');
    return [...new Set([...inView.map((c) => getCardImageUrl(defOf(c).imgFile)), ...IMAGE_URLS])];
  });
  const { getImage } = useMultiplayerImagePreloader(urls);
  const chat = useChatScale();
  const background = useGameBackground(false);
  const [portraitOk, setPortraitOk] = useState(false);
  const concede = () => {
    setAfter(null);
    setLooking(null);
    setReading(null);
    go({ state: { ...s, decision: undefined, tasks: [], log: [...s.log, `${s.names[ME]} concedes.`], game: { ...s.game, stage: 'over', winner: AI } } });
    // Their own choice: nothing to look at first.
    setLeft(false);
  };
  const endTurn = () => {
    if (!question || !mine) return showGameToast('Wait for the computer');
    const done = question.choices.find((c) => c.label === 'End the turn');
    if (done) return play(done);
    showGameToast(s.game.stage === 'preparation' ? 'Attack or skip the battle first' : 'Answer the question first');
  };
  const setPhase = (phase: string) => {
    if (phase === 'discard' && skip) play(skip);
    else if (canAttack.length > 0) setOpened(phase === 'battle');
    else if (phase === 'battle' && skip) showGameToast('You have no Hero to attack with');
  };

  const shownCard = question?.shown === undefined ? undefined : defOf(s.cards[question.shown]);
  const about: PanelContentProps['about'] = !question || !mine ? undefined
    : question.source !== undefined
      ? {
        ...asker(s, question.source),
        // The part of the ability that asks, or something else about the card.
        text: question.about,
        // In a crowded battle the button takes its room; the window up close has it.
        next: question.next?.length && !(crowded && !asking) ? `Then: ${question.next.map((id) => asker(s, id).source).join(', then ')}` : undefined,
      }
      : {
        card: shownCard && { name: shownCard.name, img: shownCard.imgFile },
        text: question.about,
      };

  const panelShown = !rolling && !!place && !(surrendering && endSeen === s && !held) && !looking && !asking;
  const panel: PanelContentProps = {
    compact,
    news,
    intro: begun || !mine || about?.source ? undefined : 'Rescue 5 Lost Souls to win. The cards that stand up in your hand can be used now.',
    about,
    ask,
    card: pickedCard && { name: pickedCard.name, img: pickedCard.imgFile },
    buttons,
    // Offered where it matters: when asked about one, and at the start of a move while it is on.
    autoPass: s.decision?.player === ME && (s.decision.kind === 'dominant' || (table.autoPass && s.decision.kind === 'turn'))
      ? { on: !!table.autoPass, set: (on) => setTable(on ? { ...settle(s, ME, { held: table.held, autoPass: true, stops: table.stops, letGo: table.letGo }) } : { ...table, autoPass: false }) }
      : undefined,
    waiting: mine || held || over || failed || after ? undefined : s.decision?.kind === 'surrender' ? 'The computer is choosing a Lost Soul to give up' : deciding ? 'The computer waits for you' : 'The computer is playing',
    word: mine ? explain(`${about?.text ?? ''} ${ask}`) : undefined,
    // Until they have used one: the gates on the bar are easy to miss.
    hint: question?.waiting && s.active === AI && s.game.stage !== 'battle' && !table.stops ? 'To stop the computer before a phase and play a Dominant, click the line before that phase at the top.' : undefined,
    onShowCard: (c) => (isTouch
      ? setReading(cardInstanceToGameCard(cardRows(s, new Map()).find((r) => r.cardImgFile === c.img)!, [], 'player1'))
      : setPreviewCard({ cardName: c.name, cardImgFile: c.img })),
  };

  if (!portraitOk && shouldGateForPortrait(viewport.w, viewport.h, inputMode)) {
    return <RotateDevicePrompt onContinueAnyway={() => setPortraitOk(true)} lobbyHref="/play" />;
  }

  return (
    <div style={{ display: 'flex', width: '100vw', height: '100dvh', background: 'var(--gf-bg-dark)', paddingRight: 'env(safe-area-inset-right)' }}>
      <div style={{
        flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', position: 'relative', paddingLeft: 'env(safe-area-inset-left)',
        backgroundImage: background, backgroundSize: 'cover', backgroundPosition: 'center',
      }}>
        <div style={compact
          ? { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 20, paddingTop: 'env(safe-area-inset-top)' }
          : { flexShrink: 0, height: 48 }}>
          <TurnIndicator
            isSolo
            // The game is kept, to go on with later.
            onLeave={() => router.push('/play')}
            game={gameState.game}
            myPlayer={gameState.myPlayer}
            opponentPlayer={gameState.opponentPlayer}
            isMyTurn={!rolling && gameState.isMyTurn}
            onSetPhase={setPhase}
            onEndTurn={endTurn}
            isFinished={over}
            onConcede={over ? undefined : concede}
            myStops={table.stops}
            holdPhase={table.stopped}
            onToggleStop={(phase, on) => setTable({ ...table, stops: on ? [...(table.stops ?? []), phase] : table.stops?.filter((p) => p !== phase) })}
            myScore={gameState.soulsRescued.me - arriving(ME)}
            opponentScore={gameState.soulsRescued.opponent - arriving(AI)}
          />
        </div>
        <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
          <MultiplayerCanvas
            gameId={GAME_ID}
            isTimerVisible={false}
            onToggleTimer={() => {}}
            getImage={getImage}
            chatScale={chat.chatScale}
            setChatScale={chat.setChatScale}
            resetChatScale={chat.resetChatScale}
            minChatScale={chat.MIN_SCALE}
            maxChatScale={chat.MAX_SCALE}
            chatStep={chat.STEP}
            compactLayout={compact}
            lessonGate={gate}
            onLessonHandle={setCanvas}
            cardMarks={cardMarks}
          />
          {rolling && (
            <PregameCeremonyOverlay
              vsComputer
              gameState={{
                ...gameState,
                game: gameState.game && (first === undefined ? gameState.game : { ...gameState.game, pregamePhase: 'revealing', currentTurn: BigInt(first) }),
                pregameAcknowledgeRoll: computerChoosesFirst,
                pregameSkipToReveal: chooseFirst,
                pregameChooseFirst: chooseFirst,
                pregameAcknowledgeFirst: begin,
              }}
            />
          )}
          <ReportButton isTouch={isTouch} onClick={() => setReporting(true)} />
          {!panelShown && <GameToastContainer />}
        </div>
        {/* In here, so that they lie over the middle of the table and leave the log in view. */}
        {over && !left && !looking && <GameOver {...result(s, ME)} won={s.game.winner === ME} level={level} onLevel={onLevel} onAgain={onAgain} onSwitch={onSwitch} onReport={() => setReporting(true)} onClose={() => setLeft(true)} />}
        {reporting && <ReportProblem game={() => ({ id: gameId, deck, level, seed, moves: (after?.table ?? table).state.game.moves ?? [] })} onClose={() => setReporting(false)} />}
      </div>
      <RightPanel
        chatMessages={gameState.chatMessages}
        gameActions={gameState.gameActions}
        myPlayerId={gameState.myPlayer?.id ?? 0n}
        onSendChat={() => {}}
        hideChat
        playerNames={{ '1': 'You', '2': 'Computer' }}
        chatScale={chat.chatScale}
      />

      <CardFlights canvas={canvas} flights={flights} land={land} poses={poses} />
      {tags.map(({ r, text, edge }, i) => (
        <div
          key={i}
          aria-hidden
          style={{
            position: 'fixed', left: edge ? r.left - 4 : r.left + r.width / 2, top: r.top + r.height / 2, transform: `translate(${edge ? 0 : '-50%'}, -50%)`, zIndex: PANEL_Z - 1, pointerEvents: 'none',
            padding: '1px 5px', borderRadius: 3, fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap', color: 'var(--gf-bg-dark)', background: 'var(--gf-accent)',
          }}
        >
          {text}
        </div>
      ))}
      {panelShown && (
        <GamePanel row={souls!} place={place!} {...panel} />
      )}

      {(asking || looking) && (
        <ModalGameProvider value={browse}>
          <ZoneBrowseModal
            key={looking ? looking.title : `${s.log.length}-${picked.join()}`}
            zoneId="deck"
            readOnly
            pick={looking
              ? {
                title: looking.title,
                hint: isTouch ? 'Tap a card to read it' : 'Hover over a card to read it',
                footer: looking.by !== undefined && (
                  <div data-ai-panel style={{ flexShrink: 0, marginTop: compact ? 6 : 12 }}>
                    <PanelContent
                      {...panel} news={{ lines: [] }} intro={undefined} about={asker(s, looking.by)} ask="" card={undefined} autoPass={undefined} waiting={undefined}
                      buttons={[{ label: 'Done', main: true, onClick: () => setLooking(null) }]}
                    />
                  </div>
                ),
              }
              : {
                title: spread === 'battle' ? `In battle: you ${total(ME)}, computer ${total(AI)}` : look?.t === 'top' && picked.length === 0 ? `The top ${look.look} cards of your deck` : `From ${places}`,
                ...(spread !== 'battle' && new Set(windowCards.map((id) => s.cards[id].owner)).size > 1 && {
                  badge: (card: GameCard) => (card.ownerId === 'player1' ? 'Yours' : 'Computer’s'),
                }),
                ...(spread === 'battle' && {
                  badge: (card: GameCard) => {
                    const c = s.cards[cardOfRow(card.instanceId)];
                    return `${c.side === ME ? 'Your side' : 'Computer'}${c.negated ? ', negated' : ''}`;
                  },
                  faded: (card: GameCard) => choosing && !step.cards.includes(cardOfRow(card.instanceId)),
                }),
                footer: (
                  <div data-ai-panel style={{ flexShrink: 0, marginTop: compact ? 6 : 12 }}>
                    <PanelContent {...panel} news={{ lines: [] }} intro={undefined} autoPass={undefined} />
                  </div>
                ),
              }}
            onClose={() => (looking ? setLooking(null) : spread ? setSpread(false) : setWindowOpen(!auto))}
            onReadCard={(card) => {
              if (looking) return isTouch ? setReading(card) : undefined;
              const id = cardOfRow(card.instanceId);
              if (spread === 'battle' && !(choosing && step.cards.includes(id))) setReading(card);
              else if (question && step.cards.includes(id)) pick(id, picked, question.choices);
              else showGameToast('You can’t take that one');
            }}
          />
        </ModalGameProvider>
      )}
      {menu && (() => {
        const def = defOf(s.cards[menu.card]);
        const inWindow = asking && document.querySelector(`[data-lesson-window] [data-card-id="${rowId(menu.card)}"]`)?.getBoundingClientRect();
        const r = canvas?.getCardRect(rowId(menu.card));
        const at = inWindow || (r && { left: r.x, top: r.y, width: r.width, height: r.height });
        if (!at) return null;
        const path = [...picked, menu.card];
        const { ready, cards } = stepAfter(menu.choices, path);
        const row = cardRows(s, new Map()).find((x) => x.id === rowId(menu.card))!;
        return (
          <CardMenu
            key={menu.card}
            card={{ name: def.name, img: def.imgFile }}
            at={at}
            above={s.cards[menu.card].zone === 'hand' && !inWindow}
            settling={pending?.card === menu.card}
            isTouch={isTouch}
            items={[
              ...ready.map((c) => ({ label: menuLabel(s, c.label, menu.card), warn: c.warn, onClick: () => play(c) })),
              ...(cards.length > 0 ? [{ label: menuLabel(s, furtherLabel(s, menu.choices, path), menu.card), onClick: () => { setMenu(null); setPicked(path); } }] : []),
            ]}
            onRead={() => { closeMenu(); setReading(cardInstanceToGameCard({ ...row, isFlipped: false, notes: row.notes && negatedNote(s, menu.card) }, [], s.cards[menu.card].owner === ME ? 'player1' : 'player2')); }}
            onClose={closeMenu}
          />
        );
      })()}
      {/* Closing the reader leaves the window under it open. */}
      {reading && <div data-modal-keep-open><CardReaderOverlay card={reading} imageUrl={getCardImageUrl(reading.cardImgFile)} onClose={() => setReading(null)} /></div>}
    </div>
  );
}
