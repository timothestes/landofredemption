'use client';

// A game against the computer, on the online play table itself.
//
// The table (MultiplayerCanvas) is the one two people play on. Its rows come
// from the rules engine through LocalConnection, and what it lets the person
// do comes from the engine's list of legal moves, through the same gate the
// lessons use. This file adds one thing on top: a panel that says what the
// computer just did and what is being asked.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CardPreviewProvider, useCardPreview } from '@/app/goldfish/state/CardPreviewContext';
import LessonHighlight, { useFollowed, sameRects } from '@/app/learn/components/LessonHighlight';
import { CardReaderOverlay } from '@/app/play/components/CardReaderOverlay';
import { ImageLoadingGate } from '@/app/play/components/ImageLoadingGate';
import MultiplayerCanvas from '@/app/play/components/MultiplayerCanvas';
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
import { STARTER_CARDS } from '@/lib/battleRules/cards';
import { defOf, isCharacter, type Card, type Player } from '@/lib/battleRules/engine';
import { createGame, type GameState } from '@/lib/battleRules/game';
import { askFor, furtherLabel, menuLabel, questionFor, result, stepAfter, type Choice } from './choices';
import { CardMenu } from './CardMenu';
import { GameOver } from './GameOver';
import { GamePanel, PANEL_Z, PanelContent, type PanelButton, type PanelContentProps } from './GamePanel';
import { LocalConnection } from './localTable';
import { advanceTable, settle, type Table } from './offers';
import { saveGame, type Level } from './savedGame';
import {
  cardOfRow, cardRows, cardsIn, gameRow, GAME_ID, logRows, playerRows, condense, retell, rowId, seatRows,
  type Pending, type Seen, type Spot,
} from './tableRows';

const ME: Player = 0;
const AI: Player = 1;

/** How long what the computer did stays up before it does the next thing: a card put down is seen at a glance, a play is read. */
const holdFor = (lines: string[]) =>
  lines.every((l) => / (puts|passes|draws) /.test(l) || l.endsWith(' passes.')) ? 1300 : Math.min(1500 + 600 * lines.length, 3800);

const IMAGE_URLS = STARTER_CARDS.map((c) => getCardImageUrl(c.imgFile));
/** Drawn on the table, so they are picked there. Everything else is picked from a window. */
const onTable = (c: Card) =>
  c.zone === 'territory' || c.zone === 'battle' || c.zone === 'bondage' || (c.owner === ME && (c.zone === 'hand' || c.zone === 'pile'));

interface AiTableProps {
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

/** What just happened: the last lines of the log, and the card they are about. */
interface News { lines: string[]; card?: { name: string; img: string }; ringed: number[]; until: number }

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

/** Cards opened only to look at. With `choose`, the person says first which of these to see. */
interface Looking { title: string; cards: number[]; choose?: { label: string; title: string; cards: number[] }[] }

/** What an ability in these lines of the log lets the person look at. */
function lookIn(s: GameState, lines: string[]): Looking | null {
  const line = lines.find((l) => l.includes(`lets ${s.names[ME].replace(/^The/, 'the')} look at`));
  if (!line) return null;
  const at = (zone: Card['zone']) => s.cards.filter((c) => c.owner === AI && c.zone === zone).map((c) => c.id);
  const hand = { title: 'The computer’s hand', cards: at('hand') };
  if (!line.includes('Reserve')) return hand;
  return {
    title: 'Look at the computer’s hand or Reserve',
    cards: [],
    choose: [{ label: 'Hand', ...hand }, { label: 'Reserve', title: 'The computer’s Reserve', cards: at('reserve') }],
  };
}

const NO_ACTIONS: ModalGameActions = {
  moveCard() {}, moveCardsBatch() {}, moveCardToTopOfDeck() {}, moveCardToBottomOfDeck() {}, shuffleDeck() {}, shuffleCardIntoDeck() {},
};

function Game({ conn, deck, seed, level, table: saved, onAgain, onSwitch, onLevel }: AiTableProps & { conn: LocalConnection }) {
  const [table, setTable] = useState<Table>(() => saved ?? settle(createGame({ decks: deck === 'K' ? ['K', 'L'] : ['L', 'K'], seed }), ME));
  const s = table.state;
  useEffect(() => saveGame({ deck, seed, level, table }), [deck, seed, level, table]);
  const [picked, setPicked] = useState<number[]>([]);
  const [pending, setPending] = useState<Pending | null>(null);
  const [territory, setTerritory] = useState<ReadonlyMap<number, Spot>>(new Map());
  /** The card whose menu is open, and what it can do. */
  const [menu, setMenu] = useState<{ card: number; choices: Choice[] } | null>(null);
  const [canvas, setCanvas] = useState<LessonCanvasHandle | null>(null);
  const [windowOpen, setWindowOpen] = useState(true);
  /** Stacked cards, opened side by side to pick one. */
  const [spread, setSpread] = useState(false);
  /** A pile or a hand opened only to look at. */
  const [looking, setLooking] = useState<Looking | null>(() => (saved ? null : lookIn(s, s.log)));
  const [reading, setReading] = useState<GameCard | null>(null);
  /** The game is over but the table is still in view: at first, and when the person asks for it. */
  const [left, setLeft] = useState(true);
  const [failed, setFailed] = useState(false);
  /** The battle is open for a Hero to be dropped in it. */
  const [opened, setOpened] = useState(false);
  const [news, setNews] = useState<News>(() => (saved
    ? { lines: s.log.slice(-2).map((l) => retell(l.trim(), s.names, ME)), ringed: [], until: 0 }
    : { lines: [], ringed: [], until: 0 }));
  const [begun, setBegun] = useState(!!saved);
  const seen = useRef<Seen[]>([]);
  const { setPreviewCard, isLoupeVisible } = useCardPreview();
  const isTouch = useInputMode() === 'touch';

  // ─── Making a move ──────────────────────────────────────────────────

  const go = useCallback((next: Table, cards: number[] = [], theirs = false) => {
    const was = seen.current.length;
    const fresh = next.state.log.slice(was);
    if (fresh.length > 0) {
      const named = cards.length > 0 ? [defOf(next.state.cards[cards[0]])].map((d) => ({ name: d.name, img: d.imgFile })) : [];
      // A card the log does not name stays secret (one put face down).
      const inLog = fresh.flatMap(cardsIn);
      const card = named.find((c) => inLog.some((x) => x.name === c.name)) ?? inLog[0];
      setNews({
        lines: condense(fresh.map((l) => retell(l.trim(), next.state.names, ME))),
        card,
        ringed: cards,
        until: Date.now() + holdFor(fresh),
      });
      // The computer's card is held up to be read, as a person would.
      if (theirs && card) setPreviewCard({ cardName: card.name, cardImgFile: card.img });
      const look = lookIn(next.state, fresh);
      if (look) setLooking(look);
    }
    setPicked([]);
    setPending(null);
    setMenu(null);
    setWindowOpen(true);
    setSpread(false);
    setOpened(false);
    setTable(next);
  }, [setPreviewCard]);

  // The computer's move.
  const until = useRef(0);
  until.current = news.until;
  useEffect(() => {
    if (!s.decision || s.decision.player !== AI || looking) return;
    const { decision } = s;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const worker = new Worker(new URL('./ai.worker.ts', import.meta.url));
    worker.onmessage = ({ data: index }: MessageEvent<number>) => {
      timer = setTimeout(
        () => go(advanceTable(table, index, ME), decision.options[index].cards, true),
        // Turning a Dominant down is nothing to watch.
        decision.kind === 'dominant' && index === decision.options.length - 1 ? 0 : Math.max(0, until.current - Date.now()),
      );
    };
    worker.onerror = () => setFailed(true);
    worker.postMessage({ state: { ...s, log: [] }, level });
    return () => {
      worker.terminate();
      clearTimeout(timer);
    };
  }, [s, table, go, looking, level]);

  // The last play is seen before the result covers it.
  useEffect(() => {
    if (s.game.stage !== 'over') return;
    const timer = setTimeout(() => setLeft(false), 2500);
    return () => clearTimeout(timer);
  }, [s]);

  // ─── The question, one card at a time ───────────────────────────────

  const question = useMemo(() => questionFor(table, ME), [table]);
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
    if (stepAfter(choices, path).ready.length > 0) return setMenu({ card: id, choices });
    setMenu(null);
    setSpread(false);
    setPicked(path);
  }, []);

  const press = useCallback((row: string) => {
    const id = cardOfRow(row);
    const card = s.cards[id];
    if (question && step.cards.includes(id)) return pick(id, picked, question.choices);
    // Aimed at a weapon under the character carrying it.
    const carried = step.cards.filter((x) => s.cards[x].equippedTo === id && s.cards[x].zone === 'territory');
    if (question && carried.length === 1) return pick(carried[0], picked, question.choices);
    if (carried.length > 1) return setSpread(true);
    // Aimed at a card this one lies on.
    if (card.zone === 'battle' && step.cards.some((x) => s.cards[x].zone === 'battle' && s.cards[x].side === card.side && s.cards[x].id !== id)) return setSpread(true);
    if (picked.includes(id)) return back();
    if (question && stepAfter(question.choices, []).cards.includes(id)) {
      setPending(null);
      return pick(id, [], question.choices);
    }
    if (isTouch) {
      const r = cardRows(s, new Map(), 0).find((x) => x.id === rowId(id));
      if (r && !(card.zone === 'pile' && card.owner === AI) && !(card.zone === 'hand' && card.owner === AI)) {
        setReading(cardInstanceToGameCard(r, [], card.owner === ME ? 'player1' : 'player2'));
      }
    } else showGameToast(mine ? 'You can’t use that card now' : 'Wait for the computer');
  }, [s, step, picked, question, mine, back, pick, isTouch]);

  const drop = useCallback((id: number, zone: string, posX: string, posY: string) => {
    if (!question) return;
    const fits = [...question.choices, ...question.quiet].filter((c) => c.cards[0] === id && (c.to as string[]).includes(zone));
    if (fits.length === 0) return;
    if (fits.length === 1 && fits[0].cards.length === 1) return play(fits[0]);
    // More to say: it waits where it was put.
    pick(id, [], fits);
    if (zone === 'battle' || zone === 'territory') setPending({ card: id, zone, posX, posY });
  }, [question, play, pick]);

  // ─── The rows the table draws ───────────────────────────────────────

  useLayoutEffect(() => {
    conn.commit({
      game: [gameRow(s, opened)],
      cardInstance: cardRows(s, territory, canvas?.getBattleCardRelWidth() ?? 0, pending),
      gameAction: logRows(s, ME, seen.current),
    });
  }, [conn, s, territory, pending, canvas, opened]);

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
    } else if (what.kind === 'drop' && what.zone === 'territory' && what.seat === AI && question?.choices.some((c) => String(rowId(c.cards[0] ?? -1)) === what.cardId && c.to.includes('battle'))) {
      // Sent over the line at the other side is an attack too.
      drop(cardOfRow(what.cardId!), 'battle', '', '');
    } else if (what.kind === 'card' || what.kind === 'drop') {
      showGameToast(mine ? 'You can’t do that with this card now' : 'Wait for the computer');
    }
  }, [s, mine, question, drop]);

  const gate = useMemo((): LessonGate => {
    const drags = question && picked.length === 0 ? [...question.choices, ...question.quiet].filter((c) => c.cards.length > 0 && c.to.length > 0) : [];
    const surrender = s.decision?.kind === 'surrender' && s.decision.player === ME;
    return {
      moves: drags.map((c) => ({ cardId: String(rowId(c.cards[0])), to: c.to.map((zone) => ({ zone, seat: ME })) })),
      controls: surrender ? ['soul-chooser'] : [],
      souls: surrender ? s.decision!.options.map((o) => String(rowId(o.cards[0]))) : undefined,
      onCardPress: press,
      rulesEndBattles: true,
      battleBanner: opened ? 'Put a Hero here to attack' : s.game.stage === 'battle' && !surrender ? (mine ? question.about : 'The computer is deciding') : undefined,
      onDenied: denied,
    };
  }, [question, mine, picked, s, press, denied, opened]);

  // ─── Windows of cards ───────────────────────────────────────────────

  const surrendering = s.decision?.kind === 'surrender';
  const boardCards = step.cards.filter((id) => onTable(s.cards[id]));
  /** Hard to hit on the table: in battle, or a weapon under its carrier. */
  const carriedAway = (id: number) => s.cards[id].zone === 'territory' && s.cards[id].equippedTo !== undefined;
  const stacked = boardCards.filter((id) => s.cards[id].zone === 'battle' || carriedAway(id));
  const windowCards = spread ? stacked : step.cards.filter((id) => !onTable(s.cards[id]));
  const auto = boardCards.length === 0;
  const look = s.decision?.player === ME ? s.decision.options[0].then.find((t) => t.t === 'top') : undefined;
  const alsoSeen = look?.t === 'top' && picked.length === 0 && !spread ? s.decks[ME].slice(0, look.look).filter((id) => !step.cards.includes(id)) : [];
  const browse = useMemo(() => {
    const ids = looking?.cards ?? [...windowCards, ...alsoSeen];
    const rows = new Map(cardRows(s, new Map(), 0).map((r) => [cardOfRow(r.id), r]));
    return { zones: { deck: ids.map((id) => cardInstanceToGameCard(rows.get(id)!, [], s.cards[id].owner === ME ? 'player1' as const : 'player2' as const)) }, actions: NO_ACTIONS };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, looking, windowCards.join(), alsoSeen.join()]);
  const places = [...new Set([...windowCards, ...alsoSeen].map((id) => {
    const c = s.cards[id];
    if (c.zone === 'battle') return 'the battle';
    if (c.zone === 'territory') return `${c.owner === ME ? 'your' : 'the computer’s'} territory`;
    return `${c.owner === ME ? 'your' : 'the computer’s'} ${c.zone === 'reserve' ? 'Reserve' : c.zone === 'discard' ? 'discard pile' : 'deck'}`;
  }))].join(' and ');
  const asking = !looking && windowCards.length + alsoSeen.length > 0 && (spread || windowOpen !== !auto);

  // ─── The panel ──────────────────────────────────────────────────────

  const over = s.game.stage === 'over';
  const buttons: PanelButton[] = [];
  let ask = '';
  if (over) {
    ask = result(s, ME).title;
    buttons.push({ label: 'What next?', main: true, onClick: () => setLeft(false) });
  } else if (failed) {
    ask = 'The computer stopped working, so this game can’t go on.';
    buttons.push({ label: 'New game', main: true, onClick: onAgain });
  } else if (question && !surrendering && (mine || picked.length > 0)) {
    ask = picked.length === 0 ? question.ask || askFor(s, question.choices, picked) : askFor(s, question.choices, picked);
    if (windowCards.length + alsoSeen.length > 0 && !asking) {
      buttons.push({ label: `Look through ${places}`, onClick: () => setWindowOpen(auto) });
    }
    else if (!asking && (stacked.some(carriedAway) || (stacked.length > 1 && stacked.some((id) => !isCharacter(s.cards[id]))))) {
      buttons.push({ label: stacked.some(carriedAway) ? 'Show stacked cards' : 'Show the battle cards', onClick: () => setSpread(true) });
    }
    const only = step.ready.length + buttons.length === 1 && step.cards.length === 0;
    for (const c of step.ready) buttons.push({ label: c.label.replace('opponent’s', 'computer’s'), main: only, onClick: () => play(c) });
    if (picked.length > 0) buttons.push({ label: 'Back', onClick: back });
  }
  const pickedCard = picked.length > 0 ? defOf(s.cards[picked.at(-1)!]) : undefined;

  // ─── Rings ──────────────────────────────────────────────────────────

  const covered = surrendering || asking || !!looking;
  const playable = covered ? [] : picked.length > 0 ? [...picked, ...boardCards] : boardCards;
  const playableRings = useCardRects(canvas, s, playable);
  const newsRings = useCardRects(canvas, s, covered || mine || over ? [] : news.ringed.filter((id) => !playable.includes(id)));

  // ─── The shell, as on the online play page ──────────────────────────

  const gameState = useGameState(GAME_ID);
  const faceUp = useMemo(() => s.cards.filter((c) => onTable(c) || c.zone === 'redeemed').map((c) => getCardImageUrl(defOf(c).imgFile)), [s]);
  // What is on the table loads first.
  const [urls] = useState(() => [...new Set([...faceUp, ...IMAGE_URLS])]);
  const { getImage, areUrlsLoaded, progress } = useMultiplayerImagePreloader(urls);
  const [shown, setShown] = useState(false);
  const loaded = areUrlsLoaded(faceUp);
  useEffect(() => {
    if (loaded) setShown(true);
    const timer = setTimeout(() => setShown(true), 15000);
    return () => clearTimeout(timer);
  }, [loaded]);
  const chat = useChatScale();
  const background = useGameBackground(false);
  const [portraitOk, setPortraitOk] = useState(false);
  const inputMode = useInputMode();
  const compact = isCompactTouchViewport(viewport.w, viewport.h, inputMode);
  const [souls] = useFollowed(canvas, () => {
    const r = canvas?.getZoneRect('land-of-bondage', ME);
    return r ? [{ left: r.x, top: r.y, width: r.width, height: r.height }] : [];
  }, sameRects);

  const mySouls = useCardRects(canvas, s, s.cards.filter((c) => c.owner === ME && c.zone === 'bondage').map((c) => c.id));
  const soulsEnd = Math.max(0, ...mySouls.map((r) => r.left + r.width));

  const endTurn = () => {
    if (!question || !mine) return showGameToast('Wait for the computer');
    const done = question.choices.find((c) => c.label === 'End the turn');
    if (done) return play(done);
    showGameToast(s.game.stage === 'preparation' ? 'Attack or skip the battle first' : 'Answer the question first');
  };
  const setPhase = (phase: string) => {
    const skip = question?.choices.find((c) => c.label === 'Skip the battle');
    if (phase === 'discard' && skip) play(skip);
    else if (skip && question?.choices.some((c) => c.to.includes('battle'))) setOpened(phase === 'battle');
    else if (phase === 'battle' && skip) showGameToast('You have no Hero to attack with');
  };

  const panel: PanelContentProps = {
    compact,
    news,
    intro: begun ? undefined : 'Rescue 5 Lost Souls to win. Cards with a green outline can be used now.',
    about: question && mine ? { source: question.source, card: question.source ? cardsIn(question.source)[0] : undefined, text: compact && s.game.stage === 'battle' && !question.source ? undefined : question.about } : undefined,
    ask,
    card: pickedCard && { name: pickedCard.name, img: pickedCard.imgFile },
    buttons,
    // Offered where it matters: when asked about one, and at the start of a move while it is on.
    autoPass: s.decision?.player === ME && (s.decision.kind === 'dominant' || (table.autoPass && s.decision.kind === 'turn'))
      ? { on: !!table.autoPass, set: (on) => setTable(on ? { ...settle(s, ME, { held: table.held, autoPass: true }) } : { ...table, autoPass: false }) }
      : undefined,
    waiting: !mine && !over && !failed,
    onShowCard: (c) => (isTouch
      ? setReading(cardInstanceToGameCard(cardRows(s, new Map(), 0).find((r) => r.cardImgFile === c.img)!, [], 'player1'))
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
            lobbyPath="/play"
            game={gameState.game}
            myPlayer={gameState.myPlayer}
            opponentPlayer={gameState.opponentPlayer}
            isMyTurn={gameState.isMyTurn}
            onSetPhase={setPhase}
            onEndTurn={endTurn}
            myScore={gameState.soulsRescued.me}
            opponentScore={gameState.soulsRescued.opponent}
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
          />
          <ImageLoadingGate open={!shown} progress={progress} />
          <GameToastContainer />
        </div>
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

      {shown && <LessonHighlight rects={newsRings} zIndex={PANEL_Z - 1} dim={false} />}
      {shown && <LessonHighlight rects={playableRings} zIndex={PANEL_Z - 1} dim={false} color="#4ade80" />}
      {shown && souls && !surrendering && !looking && !asking && (
        <GamePanel row={souls} soulsEnd={soulsEnd} {...panel} />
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
                hint: looking.choose ? 'You may see one of them.' : isTouch ? 'Tap a card to read it' : 'Hover over a card to read it',
                footer: looking.choose && (
                  <PanelContent
                    {...panel} news={{ lines: [] }} intro={undefined} about={undefined} ask="" card={undefined} autoPass={undefined} waiting={false}
                    buttons={looking.choose.map((c) => ({ label: c.label, onClick: () => setLooking(c) }))}
                  />
                ),
              }
              : {
                title: look?.t === 'top' && picked.length === 0 ? `The top ${look.look} cards of your deck` : `From ${places}`,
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
              if (question && step.cards.includes(id)) pick(id, picked, question.choices);
              else showGameToast('You can’t take that one');
            }}
          />
        </ModalGameProvider>
      )}
      {over && !left && !looking && <GameOver {...result(s, ME)} won={s.game.winner === ME} level={level} onLevel={onLevel} onAgain={onAgain} onSwitch={onSwitch} onClose={() => setLeft(true)} />}
      {menu && (() => {
        const def = defOf(s.cards[menu.card]);
        const inWindow = asking && document.querySelector(`[data-lesson-window] [data-card-id="${rowId(menu.card)}"]`)?.getBoundingClientRect();
        const r = canvas?.getCardRect(rowId(menu.card));
        const at = inWindow || (r && { left: r.x, top: r.y, width: r.width, height: r.height });
        if (!at) return null;
        const path = [...picked, menu.card];
        const { ready, cards } = stepAfter(menu.choices, path);
        const row = cardRows(s, new Map(), 0).find((x) => x.id === rowId(menu.card))!;
        return (
          <CardMenu
            key={menu.card}
            card={{ name: def.name, img: def.imgFile }}
            at={at}
            above={s.cards[menu.card].zone === 'hand' && !inWindow}
            isTouch={isTouch}
            items={[
              ...ready.map((c) => ({ label: menuLabel(s, c.label, menu.card), onClick: () => play(c) })),
              ...(cards.length > 0 ? [{ label: menuLabel(s, furtherLabel(s, menu.choices, path), menu.card), onClick: () => { setMenu(null); setPicked(path); } }] : []),
            ]}
            onRead={() => { closeMenu(); setReading(cardInstanceToGameCard({ ...row, isFlipped: false }, [], s.cards[menu.card].owner === ME ? 'player1' : 'player2')); }}
            onClose={closeMenu}
          />
        );
      })()}
      {reading && <CardReaderOverlay card={reading} imageUrl={getCardImageUrl(reading.cardImgFile)} onClose={() => setReading(null)} />}
    </div>
  );
}
