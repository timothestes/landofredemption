'use client';

import { useGameBackground } from '@/app/shared/hooks/useGameBackground';
import { WaitingBackgroundControl } from './WaitingBackgroundControl';
import { LobbySettingRow, LobbySwitch, lobbyTextButtonClass } from './LobbySettingRow';
import { getCardImageUrl } from '@/app/shared/utils/cardImageUrl';
import { STARTER_FACES } from '../lib/starterFaces';
import { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeftRight, Check, Copy, Pencil } from 'lucide-react';
import TopNav from '@/components/top-nav';
import { DeckPickerModal } from './DeckPickerModal';
import { ForgeDeckPickerModal } from '@/app/forge/play/games/ForgeDeckPicker';
import type { DeckOption } from './DeckPickerCard';
import { loadDeckForGame } from '../actions';
import { loadForgeDeckForGame } from '@/app/forge/lib/playDecks';
import type { GameState } from '../hooks/useGameState';
import { useInputMode } from '@/app/shared/hooks/useInputMode';
import { DebugOverlay } from './DebugOverlay';

// ---------------------------------------------------------------------------
// Timing constants
// ---------------------------------------------------------------------------

const RITUAL_TUMBLE_MS = 1200;
const RITUAL_TUMBLE_FRAMES = 18;
const ROLLING_RESULT_DISPLAY_MS = 2200;
const CHOOSE_TIME_LIMIT_S = 30;
const REVEAL_AUTO_ACK_MS = 1500;
// How long the roll winner can still change who goes first. Must stay well
// under the server's 8s reveal backstop (REVEAL_TIMEOUT_MICROS), which is not
// re-armed on a change, leaving the opponent time to re-ack after a late one.
const REVEAL_CHANGE_WINDOW_MS = 3000;
// Taps on the Change button are ignored this long after it appears (and after
// each change), so the second tap of a double-tap can't reverse the choice.
const CHANGE_TAP_GUARD_MS = 400;
// The roll winner's action area keeps this height from the choice buttons to
// the reveal, so the card doesn't shrink and re-centre under their pointer.
// The choice buttons end 128px down; the reveal pins Change to the bottom of
// this height, 140px down, so it never sits where either choice button was.
const WINNER_ACTION_AREA_MIN_H = 'min-h-[184px]';
// On a phone held sideways, a game against the computer puts the two choices
// side by side, so the card fits the screen. They end 76px down, and Change
// starts 88px down.
const VS_COMPUTER_ACTION_AREA_MIN_H = `${WINNER_ACTION_AREA_MIN_H} [@media(max-height:500px)]:min-h-[132px]`;

// ---------------------------------------------------------------------------
// OpponentDisconnectBanner — shown during pregame when opponent drops
// ---------------------------------------------------------------------------

function OpponentDisconnectBanner({ connectionStatus }: { connectionStatus: 'connected' | 'reconnecting' | 'disconnected' }) {
  if (connectionStatus === 'connected') return null;

  const isReconnecting = connectionStatus === 'reconnecting';

  return (
    <div className={`mb-3 rounded border px-3 py-2 text-xs ${
      isReconnecting
        ? 'border-yellow-500/30 bg-yellow-500/10 text-yellow-300/90'
        : 'border-red-500/30 bg-red-500/10 text-red-300/90'
    }`}>
      <span className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle" style={{
        backgroundColor: isReconnecting ? '#eab308' : '#ef4444',
        boxShadow: `0 0 4px ${isReconnecting ? 'rgba(234, 179, 8, 0.6)' : 'rgba(239, 68, 68, 0.6)'}`,
      }} />
      {isReconnecting
        ? 'Opponent disconnected — waiting for reconnect...'
        : 'Opponent has left the game. It will be cancelled shortly.'}
    </div>
  );
}

// ---------------------------------------------------------------------------
// OpponentJoinedToast — brief host-side beat when the ceremony starts, so the
// jump out of the waiting room / practice mode isn't a cold cut (WS-3 §3).
// ---------------------------------------------------------------------------

export function OpponentJoinedToast({ name }: { name: string }) {
  return (
    <motion.div
      // Horizontal centering lives in framer's x, not a Tailwind translate
      // class — motion.div owns the inline transform and would clobber
      // -translate-x-1/2, leaving the toast hanging right of center.
      initial={{ opacity: 0, y: -8, x: '-50%' }}
      animate={{ opacity: 1, y: 0, x: '-50%' }}
      transition={{ duration: 0.25 }}
      // On short landscape-phone viewports top-16 lands squarely on the
      // ceremony card's player names — drop to the bottom edge there instead
      // (the hand isn't dealt yet while this toast shows, so it's clear).
      className="absolute top-16 [@media(max-height:500px)]:top-auto [@media(max-height:500px)]:bottom-3 left-1/2 z-50 rounded-lg border border-amber-200/20 bg-black/85 backdrop-blur-sm px-4 py-2.5 pointer-events-none"
    >
      <p className="font-cinzel text-sm text-amber-200/90 tracking-wide whitespace-nowrap">
        ⚔️ {name} joined — rolling for first player…
      </p>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export type BracketSwap = {
  hostSide: 'a' | 'b';
  otherDeckName: string;
  onSwap: (side: 'a' | 'b') => Promise<
    { ok: true; deck: { id: string; name: string; paragon: string } } | { ok: false; error: string }
  >;
};

interface PregameScreenProps {
  code: string;
  lifecycle: 'waiting' | 'pregame';
  gameId: bigint | null;
  gameState: GameState;
  myDisplayName: string;
  myDeckName?: string;
  goldfishDeck: import('@/app/goldfish/types').DeckDataForGoldfish | null;
  onPractice: () => void;
  /** Opens a starter deck game against the computer, right here in the waiting room. */
  onPlayComputer: () => void;
  onBackToLobby: () => void;
  onUpdateMessage?: (message: string) => void;
  onTogglePublic?: (isPublic: boolean) => void;
  // True for Forge playtest games — "Change deck" opens the Forge deck picker
  // and swaps go through loadForgeDeckForGame (sanitized deckData + paragon).
  isForge?: boolean;
  // Called after a successful pregame deck swap so the owner can keep local
  // deck state (gameParams, sessionStorage, practice goldfish deck) in sync.
  onDeckChanged?: (next: { deckId: string; deckName: string; deckData: string; paragon: string }) => void;
  // Bracket host only: swap which of the match's two decks the host plays before
  // the friend joins. onSwap persists the choice and returns the host's new deck.
  bracketSwap?: BracketSwap;
  // Replaces the default /play?join= invite link (bracket games invite to a designated deck).
  inviteUrl?: string;
}

// ---------------------------------------------------------------------------
// PregameScreen — default export, unified layout shell
// ---------------------------------------------------------------------------

export default function PregameScreen({
  code,
  lifecycle,
  gameId,
  gameState,
  myDisplayName,
  myDeckName,
  goldfishDeck,
  onPractice,
  onPlayComputer,
  onBackToLobby,
  onUpdateMessage,
  onTogglePublic,
  isForge,
  onDeckChanged,
  bracketSwap,
  inviteUrl,
}: PregameScreenProps) {
  const { game, myPlayer, opponentPlayer } = gameState;
  const backgroundImage = useGameBackground(isForge);

  const phase = game?.pregamePhase ?? '';
  const isWaiting = lifecycle === 'waiting';

  // During pregame, if there's no myPlayer, show spectator view
  if (lifecycle === 'pregame' && !myPlayer && game) {
    return (
      <>
        <TopNav />
        <div className="flex min-h-[calc(100vh-56px)] items-center justify-center px-4">
          <SpectatorPregameView game={game} />
        </div>
      </>
    );
  }

  // Derive ready state from game flags
  const isSeat0 = myPlayer ? myPlayer.seat.toString() === '0' : false;
  const myReady = game ? (isSeat0 ? game.pregameReady0 : game.pregameReady1) : false;
  const opponentReady = game ? (isSeat0 ? game.pregameReady1 : game.pregameReady0) : false;

  // Derive roll results
  const myRoll = game ? (isSeat0 ? Number(game.rollResult0) : Number(game.rollResult1)) : 0;
  const opponentRoll = game ? (isSeat0 ? Number(game.rollResult1) : Number(game.rollResult0)) : 0;
  const iWonRoll = myPlayer && game ? myPlayer.seat.toString() === game.rollWinner : false;
  const opponentName = opponentPlayer?.displayName || 'Opponent';

  return (
    <>
      <TopNav />
      {/* overflow-y-auto + the card's my-auto (not justify-center — that
          clips the top of overflowing content in a scroll container) keep
          the whole card reachable on short landscape phones, where the stack
          is taller than the screen. pt clears the sticky z-50 TopNav, which
          otherwise covers the "Back to lobby" row of this z-auto container. */}
      <div className="fixed inset-0 flex flex-col items-center overflow-y-auto bg-black pt-[68px] pb-4">
        {/* Board backdrop — Forge playtest games get a distinct background. */}
        <div
          className="absolute inset-0 bg-cover bg-no-repeat opacity-40"
          style={{ backgroundImage, backgroundPosition: 'center 70%' }}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ background: 'radial-gradient(ellipse 90% 85% at 50% 50%, transparent 60%, rgba(0,0,0,0.85) 100%)' }}
        />

        <div className="relative z-10 my-auto shrink-0 rounded-xl border border-amber-200/10 bg-black/60 backdrop-blur-sm p-6 sm:p-8 [@media(max-height:500px)]:!p-4 text-center max-w-md w-full mx-4">
          {/* Back to lobby */}
          <div className="text-left mb-4">
            <button
              onClick={onBackToLobby}
              className="inline-flex items-center gap-1 text-xs text-amber-200/40 hover:text-amber-200/60 transition-colors"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
              </svg>
              Back to lobby
            </button>
          </div>

          {/* Game code header — always visible */}
          <GameCodeHeader code={code} inviteUrl={inviteUrl} />

          {/* Player cards */}
          <PlayerCards
            isWaiting={isWaiting}
            phase={phase}
            myDisplayName={myPlayer?.displayName ?? myDisplayName}
            myDeckName={myDeckName}
            opponentName={opponentName}
            hasOpponent={!!opponentPlayer}
            myRoll={myRoll}
            opponentRoll={opponentRoll}
            iWonRoll={iWonRoll}
            myPlayer={myPlayer}
            gameState={gameState}
            showDice={phase === 'rolling' || phase === 'choosing' || phase === 'revealing'}
            isForge={isForge}
            onDeckChanged={onDeckChanged}
            bracketSwap={bracketSwap}
          />

          {/* Action area — contextual */}
          <div className="mt-5">
            {isWaiting ? (
              <WaitingActions
                goldfishDeck={goldfishDeck}
                onPractice={onPractice}
                onPlayComputer={onPlayComputer}
                onUpdateMessage={onUpdateMessage}
                isPublic={game?.isPublic ?? true}
                onTogglePublic={onTogglePublic}
              />
            ) : phase === 'rolling' || phase === 'choosing' ? (
              <>
                <OpponentDisconnectBanner connectionStatus={gameState.opponentConnectionStatus} />
                <RollAndChooseArea
                  gameState={gameState}
                  phase={phase}
                  iWonRoll={iWonRoll}
                  opponentName={opponentName}
                  myPlayer={myPlayer}
                />
              </>
            ) : phase === 'revealing' ? (
              <>
                <OpponentDisconnectBanner connectionStatus={gameState.opponentConnectionStatus} />
                <RevealArea
                  gameState={gameState}
                  myPlayer={myPlayer}
                  opponentName={opponentName}
                  iWonRoll={iWonRoll}
                />
              </>
            ) : null}
          </div>
        </div>
      </div>

      <DebugOverlay
        tone="amber"
        text={`code: ${code} · gameId: ${gameId === null ? 'none' : String(gameId)} · phase: ${lifecycle}${phase ? `/${phase}` : ''} · players: ${(myPlayer ? 1 : 0) + (opponentPlayer ? 1 : 0)}/2 · spectators: ${gameState.spectators?.length ?? 0} · ready: ${myReady ? 'me' : '—'}${opponentReady ? '+opp' : ''}`}
      />
    </>
  );
}

// ---------------------------------------------------------------------------
// GameCodeHeader — game code display + copy buttons
// ---------------------------------------------------------------------------

export function GameCodeHeader({ code, inviteUrl }: { code: string; inviteUrl?: string }) {
  const [copied, setCopied] = useState(false);

  const copyInviteLink = () => {
    const url = inviteUrl ?? (typeof window !== 'undefined' ? `${window.location.origin}/play?join=${code}` : code);
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // The code still copies on click; the green button below it is the obvious
  // way to do it. The icon sits in the button, not beside the code, so the
  // code stays dead centre.
  return (
    <div className="mb-5">
      <p className="text-[10px] uppercase tracking-[0.2em] text-amber-200/50 font-cinzel">Game Code</p>
      <button
        onClick={copyInviteLink}
        title="Copy invite link"
        className="group mx-auto mt-1 block"
      >
        {/* pl balances tracking-wider's trailing space after the last letter */}
        <span className="pl-[0.05em] font-mono text-4xl sm:text-5xl font-bold tracking-wider text-amber-200/90 group-hover:text-amber-200 transition-colors select-none">
          {code}
        </span>
      </button>
      <button
        onClick={copyInviteLink}
        className="mx-auto mt-3 flex h-9 w-fit items-center gap-2 rounded-md bg-[#157F4D] px-4 text-sm font-medium text-white hover:bg-[#157F4D]/90 transition-colors"
      >
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
        {copied ? 'Invite link copied' : 'Copy invite link'}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// PlayerCards — two-column grid with player info, dice, ready button
// ---------------------------------------------------------------------------

function PlayerCards({
  isWaiting,
  phase,
  myDisplayName,
  myDeckName,
  opponentName,
  hasOpponent,
  myRoll,
  opponentRoll,
  iWonRoll,
  myPlayer,
  gameState,
  showDice,
  isForge,
  onDeckChanged,
  bracketSwap,
}: {
  isWaiting: boolean;
  phase: string;
  myDisplayName: string;
  myDeckName?: string;
  opponentName: string;
  hasOpponent: boolean;
  myRoll: number;
  opponentRoll: number;
  iWonRoll: boolean;
  myPlayer: any;
  gameState: GameState;
  showDice: boolean;
  isForge?: boolean;
  onDeckChanged?: (next: { deckId: string; deckName: string; deckData: string; paragon: string }) => void;
  bracketSwap?: BracketSwap;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [isChangingDeck, setIsChangingDeck] = useState(false);
  const [changeError, setChangeError] = useState<string | null>(null);

  const handleDeckSelected = async (deck: DeckOption) => {
    setPickerOpen(false);
    setIsChangingDeck(true);
    setChangeError(null);
    try {
      const result = await loadDeckForGame(deck.id);
      const deckData = JSON.stringify(result.deckData);
      const paragon = deck.paragon || '';
      gameState.pregameChangeDeck(deck.id, deckData, paragon);
      onDeckChanged?.({ deckId: deck.id, deckName: deck.name, deckData, paragon });
    } catch (e) {
      console.error('Failed to change deck:', e);
      setChangeError('Failed to load deck.');
    } finally {
      setIsChangingDeck(false);
    }
  };

  // Bracket swap: persist first (the invite page follows the saved side), then
  // load the new deck into the lobby; if loading fails, put the saved side back.
  const handleBracketSwap = async () => {
    if (!bracketSwap) return;
    const toSide = bracketSwap.hostSide === 'a' ? 'b' : 'a';
    setIsChangingDeck(true);
    setChangeError(null);
    try {
      const r = await bracketSwap.onSwap(toSide);
      if (r.ok === false) { setChangeError(r.error); return; }
      try {
        const result = await loadDeckForGame(r.deck.id);
        const deckData = JSON.stringify(result.deckData);
        gameState.pregameChangeDeck(r.deck.id, deckData, r.deck.paragon);
        onDeckChanged?.({ deckId: r.deck.id, deckName: r.deck.name, deckData, paragon: r.deck.paragon });
      } catch (e) {
        console.error('Failed to swap decks:', e);
        await bracketSwap.onSwap(bracketSwap.hostSide);
        setChangeError('Failed to load deck.');
      }
    } finally {
      setIsChangingDeck(false);
    }
  };

  // Forge swap — deckData/paragon must come from loadForgeDeckForGame (the
  // sanitized server action), never assembled client-side.
  const handleForgeDeckSelected = async (deckId: string) => {
    setPickerOpen(false);
    setIsChangingDeck(true);
    setChangeError(null);
    try {
      const r = await loadForgeDeckForGame(deckId);
      if (r.ok === false) {
        setChangeError(r.error);
        return;
      }
      const deckData = JSON.stringify(r.deckData);
      gameState.pregameChangeDeck(r.deck.id, deckData, r.deck.paragon);
      onDeckChanged?.({ deckId: r.deck.id, deckName: r.deck.name, deckData, paragon: r.deck.paragon });
    } catch (e) {
      console.error('Failed to change deck:', e);
      setChangeError('Failed to load deck.');
    } finally {
      setIsChangingDeck(false);
    }
  };

  // Die animation state — track whether dice have been revealed for this session
  const [diceRevealed, setDiceRevealed] = useState(false);
  useEffect(() => {
    if (!showDice) return;
    // Start tumbling after a brief pause
    const timer = setTimeout(() => setDiceRevealed(true), 600);
    return () => clearTimeout(timer);
  }, [showDice]);

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        {/* My card */}
        <div className="rounded-lg border border-[#c4955a]/30 bg-black/40 p-3 text-left">
          <p className="text-xs font-cinzel text-[#c4955a] truncate">{myDisplayName}</p>
          {isWaiting && (
            <div className="mt-1 flex flex-col items-start gap-1.5">
              <p className="text-[10px] text-amber-200/40 truncate max-w-full" title={myDeckName}>
                {myDeckName || 'Deck selected'}
              </p>
              {bracketSwap && !hasOpponent && (
                <>
                  <p className="text-[10px] text-amber-200/40 truncate max-w-full" title={bracketSwap.otherDeckName}>
                    Friend plays: <span className="text-amber-200/70">{bracketSwap.otherDeckName}</span>
                  </p>
                  <button
                    onClick={handleBracketSwap}
                    disabled={isChangingDeck}
                    className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded border border-amber-200/20 text-[11px] text-amber-200/70 hover:bg-amber-200/5 hover:text-amber-200/90 transition-colors disabled:opacity-50"
                  >
                    <ArrowLeftRight className="h-3 w-3" />
                    {isChangingDeck ? 'Swapping…' : 'Swap decks'}
                  </button>
                </>
              )}
              <button
                onClick={() => setPickerOpen(true)}
                disabled={isChangingDeck}
                className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded border border-amber-200/20 text-[11px] text-amber-200/70 hover:bg-amber-200/5 hover:text-amber-200/90 transition-colors disabled:opacity-50"
              >
                <ArrowLeftRight className="h-3 w-3" />
                {isChangingDeck ? 'Loading…' : 'Change deck'}
              </button>
              {changeError && (
                <p className="text-[10px] text-red-400/80">{changeError}</p>
              )}
            </div>
          )}
          {/* Dice during rolling+ phases */}
          {showDice && (
            <div className="mt-2 flex justify-center">
              <InlineDie
                finalValue={myRoll}
                accentColor="#c4955a"
                isWinner={iWonRoll}
                revealed={diceRevealed}
              />
            </div>
          )}
        </div>

        {/* Opponent card — an open (dashed) seat until someone joins */}
        {isWaiting || !hasOpponent ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[#4a7ab5]/35 bg-black/20 p-3 text-center">
            <p className="text-xs font-cinzel text-[#4a7ab5]">Waiting for opponent</p>
            <div className="flex gap-1">
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#4a7ab5]/50 [animation-delay:-0.3s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#4a7ab5]/50 [animation-delay:-0.15s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#4a7ab5]/50" />
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-[#4a7ab5]/30 bg-black/40 p-3 text-left">
            <p className="text-xs font-cinzel text-[#4a7ab5] truncate">{opponentName}</p>

            {/* Dice during rolling+ phases */}
            {showDice && (
              <div className="mt-2 flex justify-center">
                <InlineDie
                  finalValue={opponentRoll}
                  accentColor="#4a7ab5"
                  isWinner={!iWonRoll}
                  revealed={diceRevealed}
                />
              </div>
            )}
          </div>
        )}
      </div>

      {isForge ? (
        <ForgeDeckPickerModal
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          onSelect={handleForgeDeckSelected}
          selectedDeckId={myPlayer?.deckId}
        />
      ) : (
        <DeckPickerModal
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          onSelect={handleDeckSelected}
          selectedDeckId={myPlayer?.deckId}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// InlineDie — wraps RitualDie at size 56, with "Winner" label
// ---------------------------------------------------------------------------

export function InlineDie({
  finalValue,
  accentColor,
  isWinner,
  revealed,
}: {
  finalValue: number;
  accentColor: string;
  isWinner: boolean;
  revealed: boolean;
}) {
  // Only reveal the "Winner" label after the die has actually landed,
  // otherwise the result is spoiled before the tumble animation finishes.
  const [landed, setLanded] = useState(false);
  useEffect(() => {
    if (!revealed) {
      setLanded(false);
      return;
    }
    const timer = setTimeout(() => setLanded(true), RITUAL_TUMBLE_MS);
    return () => clearTimeout(timer);
  }, [revealed]);

  return (
    <div className="flex flex-col items-center gap-1">
      <RitualDie
        finalValue={finalValue}
        accentColor={accentColor}
        size={56}
        isWinner={isWinner}
        revealed={revealed}
      />
      {isWinner && landed && (
        <motion.span
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="text-[9px] font-cinzel uppercase tracking-widest"
          style={{ color: accentColor }}
        >
          Winner
        </motion.span>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// WaitingActions — lobby message + practice + invite link
// ---------------------------------------------------------------------------

function WaitingActions({
  goldfishDeck,
  onPractice,
  onPlayComputer,
  onUpdateMessage,
  isPublic,
  onTogglePublic,
}: {
  goldfishDeck: import('@/app/goldfish/types').DeckDataForGoldfish | null;
  onPractice: () => void;
  onPlayComputer: () => void;
  onUpdateMessage?: (message: string) => void;
  isPublic?: boolean;
  onTogglePublic?: (isPublic: boolean) => void;
}) {
  const [message, setMessage] = useState('');
  const [messageExpanded, setMessageExpanded] = useState(false);
  const [savedMessage, setSavedMessage] = useState('');
  const isTouch = useInputMode() === 'touch';

  function handleSaveMessage() {
    if (!onUpdateMessage) return;
    onUpdateMessage(message);
    setSavedMessage(message);
    setMessageExpanded(false);
  }

  return (
    <div>
      {/* Settings list — every row is label left, control right. empty:hidden
          drops the frame when none of the rows apply (signed out, Forge). */}
      <div className="divide-y divide-amber-200/10 rounded-lg border border-amber-200/10 bg-black/40 empty:hidden">
        {onUpdateMessage && (
          messageExpanded ? (
            <div className="flex min-h-[52px] items-center gap-2 px-3 py-2">
              <input
                value={message}
                onChange={(e) => setMessage(e.target.value.slice(0, 100))}
                placeholder="Lobby message"
                aria-label="Lobby message"
                maxLength={100}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveMessage();
                  if (e.key === 'Escape') setMessageExpanded(false);
                }}
                // 16px on touch — a 14px focused input makes iOS zoom the
                // whole (unscrollable) page and it doesn't zoom back.
                style={{ fontSize: isTouch ? 16 : undefined }}
                className="h-8 min-w-0 flex-1 rounded border border-amber-200/15 bg-black/40 px-2.5 text-xs text-amber-200/80 placeholder:text-amber-200/25 focus-visible:outline-none focus-visible:border-amber-200/30"
              />
              <button
                onClick={handleSaveMessage}
                className="h-8 shrink-0 rounded border border-amber-200/20 px-3 text-xs text-amber-200/70 hover:bg-amber-200/5 hover:text-amber-200/90 transition-colors"
              >
                Save
              </button>
            </div>
          ) : (
            <LobbySettingRow
              label="Lobby message"
              hint={savedMessage ? <span className="italic">&ldquo;{savedMessage}&rdquo;</span> : undefined}
            >
              <button
                onClick={() => {
                  setMessage(savedMessage);
                  setMessageExpanded(true);
                }}
                className={lobbyTextButtonClass}
              >
                <Pencil className="h-3 w-3" />
                {savedMessage ? 'Edit' : 'Add'}
              </button>
            </LobbySettingRow>
          )
        )}

        {/* Visibility — public games are listed in the lobby; private ones join by invite only */}
        {onTogglePublic && (
          <LobbySettingRow label="Public game" hint={isPublic ? 'Listed in open games' : 'Invite link only'}>
            <LobbySwitch checked={!!isPublic} onChange={onTogglePublic} label="Public game" />
          </LobbySettingRow>
        )}

        {/* Your own table background — previews on the backdrop behind this card */}
        <WaitingBackgroundControl />
      </div>

      <button
        type="button"
        onClick={onPlayComputer}
        data-waiting-computer
        className="mt-4 flex w-full items-center gap-3 rounded-lg border border-amber-200/40 bg-amber-200/10 px-3 py-2.5 text-left transition-colors hover:bg-amber-200/15"
      >
        <span aria-hidden className="flex shrink-0">
          {[STARTER_FACES.K.hero, STARTER_FACES.L.villain].map((card, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={card.img}
              src={getCardImageUrl(card.img)}
              alt=""
              className="w-10 rounded-sm"
              style={{ transform: `rotate(${i ? 6 : -6}deg)`, marginLeft: i ? -8 : 0 }}
            />
          ))}
        </span>
        <span>
          <span className="block text-sm font-semibold text-amber-100">Play the computer while you wait</span>
          <span className="block text-xs text-amber-200/70">Starter decks only. Your online game opens when someone joins.</span>
        </span>
      </button>

      {/* Practice */}
      {goldfishDeck && (
        <button
          onClick={onPractice}
          className="mt-4 w-full py-2.5 rounded-lg border border-amber-200/20 hover:bg-amber-200/5 transition-colors font-cinzel tracking-wide text-sm text-amber-200/75"
        >
          Practice with your own deck
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// PregameCeremonyOverlay — floating overlay for rolling/choosing/revealing
// phases, rendered on top of the game board in client.tsx
// ---------------------------------------------------------------------------

/** `vsComputer`: no time limit, and a word on what the choice means. */
export function PregameCeremonyOverlay({ gameState, vsComputer = false }: { gameState: GameState; vsComputer?: boolean }) {
  const { game, myPlayer, opponentPlayer } = gameState;
  if (!game || !myPlayer) return null;

  const phase = game.pregamePhase;
  const isSeat0 = myPlayer.seat.toString() === '0';
  const myRoll = isSeat0 ? Number(game.rollResult0) : Number(game.rollResult1);
  const opponentRoll = isSeat0 ? Number(game.rollResult1) : Number(game.rollResult0);
  const iWonRoll = myPlayer.seat.toString() === game.rollWinner;
  const opponentName = opponentPlayer?.displayName || 'Opponent';

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center pointer-events-none">
      <div className="pointer-events-auto rounded-xl border border-amber-200/10 bg-black/80 backdrop-blur-md p-6 sm:p-8 [@media(max-height:500px)]:!p-4 text-center max-w-md w-full mx-4 max-h-full overflow-y-auto">
        {/* Player cards with dice */}
        <PlayerCards
          isWaiting={false}
          phase={phase}
          myDisplayName={myPlayer.displayName}
          opponentName={opponentName}
          hasOpponent={!!opponentPlayer}
          myRoll={myRoll}
          opponentRoll={opponentRoll}
          iWonRoll={iWonRoll}
          myPlayer={myPlayer}
          gameState={gameState}
          showDice={true}
        />

        {/* Action area */}
        <div className="mt-5">
          {phase === 'rolling' || phase === 'choosing' ? (
            <RollAndChooseArea
              gameState={gameState}
              phase={phase}
              iWonRoll={iWonRoll}
              opponentName={opponentName}
              myPlayer={myPlayer}
              vsComputer={vsComputer}
            />
          ) : phase === 'revealing' ? (
            <RevealArea
              gameState={gameState}
              myPlayer={myPlayer}
              opponentName={opponentName}
              iWonRoll={iWonRoll}
              vsComputer={vsComputer}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// SpectatorPregameCeremonyOverlay — read-only mirror of PregameCeremonyOverlay
// for the spectator route. Same modal styling, neutral perspective (seat
// names rather than "You"/"Opponent"), no interactive buttons.
// ---------------------------------------------------------------------------

export function SpectatorPregameCeremonyOverlay({
  game,
  seat0Player,
  seat1Player,
}: {
  game: any;
  seat0Player: any;
  seat1Player: any;
}) {
  if (!game) return null;

  const phase = game.pregamePhase;
  const seat0Name = seat0Player?.displayName || 'Player 1';
  const seat1Name = seat1Player?.displayName || 'Player 2';
  const roll0 = Number(game.rollResult0) || 0;
  const roll1 = Number(game.rollResult1) || 0;
  const winnerSeat = String(game.rollWinner ?? '');
  const winnerName =
    winnerSeat === '0' ? seat0Name : winnerSeat === '1' ? seat1Name : '';

  const firstSeatStr = game.currentTurn != null ? String(game.currentTurn) : '';
  const firstSeatName =
    firstSeatStr === '0' ? seat0Name : firstSeatStr === '1' ? seat1Name : '';

  // Match the player overlay's tumble timing so the "Winner" label appears
  // at the same moment for spectators.
  const [diceRevealed, setDiceRevealed] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setDiceRevealed(true), 600);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center pointer-events-none">
      <div className="pointer-events-auto rounded-xl border border-amber-200/10 bg-black/80 backdrop-blur-md p-6 sm:p-8 text-center max-w-md w-full mx-4">
        <p className="text-xs uppercase tracking-[0.2em] text-amber-200/40 font-cinzel">
          Spectating
        </p>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="rounded-lg border border-[#c4955a]/30 bg-black/40 p-3 text-left">
            <p className="text-xs font-cinzel text-[#c4955a] truncate">{seat0Name}</p>
            <div className="mt-2 flex justify-center">
              <InlineDie
                finalValue={roll0}
                accentColor="#c4955a"
                isWinner={winnerSeat === '0'}
                revealed={diceRevealed}
              />
            </div>
          </div>
          <div className="rounded-lg border border-[#4a7ab5]/30 bg-black/40 p-3 text-left">
            <p className="text-xs font-cinzel text-[#4a7ab5] truncate">{seat1Name}</p>
            <div className="mt-2 flex justify-center">
              <InlineDie
                finalValue={roll1}
                accentColor="#4a7ab5"
                isWinner={winnerSeat === '1'}
                revealed={diceRevealed}
              />
            </div>
          </div>
        </div>

        <div className="mt-5 min-h-[2.5rem]">
          {(phase === 'rolling' || phase === 'choosing') && winnerName && (
            <>
              <p className="font-cinzel text-sm font-bold text-amber-200/90 tracking-wide">
                {winnerName} wins the roll
              </p>
              <p className="mt-2 text-xs text-amber-200/40">
                Waiting for {winnerName} to choose who goes first…
              </p>
            </>
          )}
          {phase === 'revealing' && firstSeatName && (
            <p className="font-cinzel text-sm font-bold text-amber-200/90 tracking-wide">
              {firstSeatName} goes first
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// RollAndChooseArea — winner announcement, choose buttons, timer
// ---------------------------------------------------------------------------

function RollAndChooseArea({
  gameState,
  phase,
  iWonRoll,
  opponentName,
  myPlayer,
  vsComputer = false,
}: {
  gameState: GameState;
  phase: string;
  iWonRoll: boolean;
  opponentName: string;
  myPlayer: any;
  vsComputer?: boolean;
}) {
  const { game } = gameState;
  const hasChosenRef = useRef(false);

  // Compute seconds left from server-set deadline so a page refresh
  // doesn't reset the countdown and give extra time.
  const deadlineMicros = game?.choosingDeadlineMicros ?? 0n;
  const deadlineMs = Number(deadlineMicros / 1000n);
  const computeSecondsLeft = () => Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
  const [secondsLeft, setSecondsLeft] = useState(computeSecondsLeft);

  const mySeat = myPlayer?.seat;
  const isSeat0 = mySeat?.toString() === '0';
  const myRollAcked = game ? (isSeat0 ? game.pregameReady0 : game.pregameReady1) : false;

  // Winner name for announcement
  const winnerName = iWonRoll ? 'You win' : `${opponentName} wins`;

  // Show results = dice have landed (we track this via a brief delay).
  // The timer bar is a one-shot animation, so measure the time left at the
  // moment it appears — not the secondsLeft captured at mount, which is
  // ~2s stale by then and made the bar outlast the real deadline.
  const [showResults, setShowResults] = useState(false);
  const [barRemainingMs, setBarRemainingMs] = useState(0);
  useEffect(() => {
    // Show results after tumble animation completes
    const timer = setTimeout(() => {
      setBarRemainingMs(Math.max(0, deadlineMs - Date.now()));
      setShowResults(true);
    }, RITUAL_TUMBLE_MS + 700);
    return () => clearTimeout(timer);
  }, []);

  // Auto-acknowledge roll for the loser (after tumble + display time).
  // Depend on the *stable* reducer callback (useCallback in useGameState), not
  // the whole gameState object — gameState is a fresh literal every render, so
  // depending on it resets this timer on every re-render (e.g. board/presence
  // churn behind the ceremony overlay) and the auto-ack can stall indefinitely.
  const acknowledgeRoll = gameState.pregameAcknowledgeRoll;
  useEffect(() => {
    if (iWonRoll || myRollAcked) return;
    if (phase !== 'rolling') return;
    const timer = setTimeout(() => {
      acknowledgeRoll();
    }, RITUAL_TUMBLE_MS + ROLLING_RESULT_DISPLAY_MS);
    return () => clearTimeout(timer);
  }, [iWonRoll, myRollAcked, phase, acknowledgeRoll]);

  // Countdown timer — synced to server deadline
  useEffect(() => {
    if (!showResults) return;
    const interval = setInterval(() => {
      const remaining = computeSecondsLeft();
      setSecondsLeft(remaining);
      if (remaining <= 0) clearInterval(interval);
    }, 1000);
    return () => clearInterval(interval);
  }, [showResults, deadlineMs]);

  // No client auto-choose: handle_choose_first_timeout picks for the winner
  // at choosingDeadlineMicros, so both players see it at the same moment.

  const handleChoose = (seat: bigint) => {
    if (hasChosenRef.current) return;
    hasChosenRef.current = true;
    if (phase === 'rolling') {
      // Skip to reveal — roll + choose in one step
      gameState.pregameSkipToReveal(seat);
    } else {
      // Choosing phase
      gameState.pregameChooseFirst(seat);
    }
  };

  if (!game || !myPlayer || mySeat === undefined) return null;

  // Until the dice land, the result block used to render at opacity 0 — still
  // occupying its full height. On a landscape phone that reserved a ~175px
  // void under the dice for the two seconds of the tumble. Show the status
  // line instead and let the block mount when there is something to read.
  if (!showResults) {
    return (
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.4 }}
        className="font-cinzel text-[11px] uppercase tracking-[0.18em] text-amber-200/45"
      >
        Rolling for first player&hellip;
      </motion.p>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.2 }}
      className={!iWonRoll ? undefined : vsComputer ? VS_COMPUTER_ACTION_AREA_MIN_H : WINNER_ACTION_AREA_MIN_H}
    >
      <p className="font-cinzel text-sm font-bold text-amber-200/90 tracking-wide">
        {winnerName} the roll!
      </p>

      {iWonRoll ? (
        <div className={`mt-3 flex flex-col gap-2 ${vsComputer ? '[@media(max-height:500px)]:flex-row' : ''}`}>
          <button
            onClick={() => handleChoose(mySeat)}
            className="w-full min-h-[44px] py-2.5 rounded border border-[#c4955a]/45 bg-[#c4955a]/15 font-cinzel text-xs font-bold uppercase tracking-wider text-amber-200/90 hover:bg-[#c4955a]/25 transition-colors"
          >
            I&apos;ll go first
          </button>
          <button
            onClick={() => handleChoose(isSeat0 ? BigInt(1) : BigInt(0))}
            className="w-full min-h-[44px] py-2.5 rounded border border-amber-200/15 bg-transparent font-cinzel text-xs font-bold uppercase tracking-wider text-amber-200/50 hover:text-amber-200/70 transition-colors"
          >
            {opponentName} goes first
          </button>
        </div>
      ) : (
        <p className="mt-2 text-xs text-amber-200/40">
          {vsComputer ? 'Choosing who goes first...' : myRollAcked ? 'Waiting for them to choose who goes first...' : 'Waiting...'}
        </p>
      )}

      {vsComputer && iWonRoll && (
        <p className="mt-3 text-xs text-amber-200/70">
          Whoever goes first doesn&apos;t draw 3 cards on that first turn.
        </p>
      )}

      {/* Timer bar */}
      {!vsComputer && <div className="mt-4">
          <div className="w-full h-[3px] rounded-sm bg-amber-200/[0.08] overflow-hidden">
            <motion.div
              initial={{ width: `${(barRemainingMs / (CHOOSE_TIME_LIMIT_S * 1000)) * 100}%` }}
              animate={{ width: '0%' }}
              transition={{ duration: barRemainingMs / 1000, ease: 'linear' }}
              className="h-full rounded-sm"
              style={{
                backgroundColor: secondsLeft <= 10 ? 'rgba(220, 120, 80, 0.6)' : 'rgba(196, 149, 90, 0.4)',
                transition: 'background-color 0.5s ease',
              }}
          />
        </div>
      </div>}
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// RevealArea — result message, shown to both players until the game starts
// ---------------------------------------------------------------------------

function RevealArea({
  gameState,
  myPlayer,
  opponentName,
  iWonRoll,
  vsComputer = false,
}: {
  gameState: GameState;
  myPlayer: any;
  opponentName: string;
  iWonRoll: boolean;
  vsComputer?: boolean;
}) {
  const { game } = gameState;

  // Change mounts the moment the choice lands; ignore it briefly so a
  // double-tap on a choice button can't fall through to it.
  const changeReadyAtRef = useRef(0);
  useLayoutEffect(() => {
    changeReadyAtRef.current = Date.now() + CHANGE_TAP_GUARD_MS;
  }, []);

  if (!game || !myPlayer) return null;

  const isSeat0 = myPlayer.seat.toString() === '0';
  const alreadyAcked = isSeat0 ? game.pregameReady0 : game.pregameReady1;

  const firstSeat = game.currentTurn;
  const iGoFirst = myPlayer.seat === firstSeat;

  // Build contextual headline
  let headline: string;
  if (iWonRoll) {
    headline = iGoFirst ? 'You chose to go first' : `You chose ${opponentName} to go first`;
  } else {
    headline = iGoFirst
      ? `${opponentName} chose you to go first`
      : `${opponentName} chose to go first`;
  }

  // Auto-acknowledge after display time. Depend on the *stable* reducer
  // callback, not the whole gameState object: gameState is recreated every
  // render, so depending on it makes any re-render behind the ceremony overlay
  // (opponent presence/heartbeat, reconnect blips, card/counter/chat updates)
  // clear and restart this 1.5s timer. If updates arrive faster than that, the
  // ack never fires and the "Starting game…" screen lingers until the churn
  // happens to pause. The server-side handle_reveal_timeout is the backstop.
  //
  // The roll winner holds their ack longer: that hold is the window in which
  // they can change a wrong choice. The server accepts a change only while
  // the reveal is up, and resets both acks so the opponent sees the result.
  // The opponent acks early but keeps this window, and the same bar, until the
  // winner's ack starts the game, so it closes for both at once.
  const ackDelayMs = vsComputer || iWonRoll ? REVEAL_CHANGE_WINDOW_MS : REVEAL_AUTO_ACK_MS;
  const acknowledgeFirst = gameState.pregameAcknowledgeFirst;
  useEffect(() => {
    if (alreadyAcked) return;
    const timer = setTimeout(() => {
      acknowledgeFirst();
    }, ackDelayMs);
    return () => clearTimeout(timer);
  }, [alreadyAcked, acknowledgeFirst, ackDelayMs]);

  const otherSeat = firstSeat === 0n ? 1n : 0n;

  const handleChange = () => {
    if (Date.now() < changeReadyAtRef.current) return;
    changeReadyAtRef.current = Date.now() + CHANGE_TAP_GUARD_MS;
    gameState.pregameChooseFirst(otherSeat);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className={`flex flex-col ${!iWonRoll ? '' : vsComputer ? VS_COMPUTER_ACTION_AREA_MIN_H : WINNER_ACTION_AREA_MIN_H}`}
    >
      <p className="font-cinzel text-sm font-bold text-amber-200/90 tracking-wide">
        {headline}
      </p>
      <p className="mt-2 text-xs text-amber-200/40">
        Starting game...
      </p>

      {/* Progress bar */}
      <div className="mt-3">
        <div className="w-full h-[2px] rounded-sm bg-amber-200/[0.06] overflow-hidden">
          <motion.div
            initial={{ width: '100%' }}
            animate={{ width: '0%' }}
            transition={{ duration: REVEAL_CHANGE_WINDOW_MS / 1000, ease: 'linear' }}
            className="h-full rounded-sm bg-[#c4955a]/40"
          />
        </div>
      </div>

      {/* Pinned to the bottom of the reserved height: the space above it,
          where the choice buttons were, stays empty for a stray second tap. */}
      {iWonRoll && !alreadyAcked && (
        <div className="mt-auto pt-3">
          <button
            onClick={handleChange}
            className="w-full min-h-[44px] py-2.5 rounded border border-amber-200/15 bg-transparent font-cinzel text-xs font-bold uppercase tracking-wider text-amber-200/50 hover:text-amber-200/70 transition-colors"
          >
            {iGoFirst ? `Change: ${opponentName} goes first` : "Change: I'll go first"}
          </button>
        </div>
      )}
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Pregame D20 face — hexagonal d20 SVG face
// ---------------------------------------------------------------------------

function PregameD20({ value, size, accentColor }: { value: number | '?'; size: number; accentColor: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100">
      <polygon
        points="50,4 96,27 96,73 50,96 4,73 4,27"
        fill="#1a1308"
        stroke={accentColor}
        strokeWidth={2}
      />
      <polygon
        points="50,12 88,31 88,69 50,88 12,69 12,31"
        fill="none"
        stroke={`${accentColor}30`}
        strokeWidth={1}
      />
      <text
        x="50"
        y="28"
        textAnchor="middle"
        fontFamily="Georgia, serif"
        fontSize="11"
        fill={`${accentColor}99`}
        letterSpacing="1"
      >
        d20
      </text>
      <text
        x="50"
        y="62"
        textAnchor="middle"
        fontFamily="Georgia, serif"
        fontSize="28"
        fontWeight="bold"
        fill="#e8d5a3"
      >
        {String(value)}
      </text>
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Spark particles — burst outward from center on die landing
// ---------------------------------------------------------------------------

const RITUAL_SPARK_COUNT = 10;

function SparkBurst({ color, size }: { color: string; size: number }) {
  const sparks = useMemo(() =>
    Array.from({ length: RITUAL_SPARK_COUNT }, (_, i) => {
      const angle = (i / RITUAL_SPARK_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const dist = size * 0.6 + Math.random() * size * 0.4;
      return {
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist,
        delay: Math.random() * 0.08,
        scale: 0.5 + Math.random() * 0.8,
      };
    }),
  [size]);

  return (
    <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      {sparks.map((s, i) => (
        <motion.div
          key={i}
          initial={{ x: size / 2, y: size / 2, scale: s.scale, opacity: 1 }}
          animate={{ x: size / 2 + s.x, y: size / 2 + s.y, scale: 0, opacity: 0 }}
          transition={{ duration: 0.5, delay: s.delay, ease: 'easeOut' }}
          style={{
            position: 'absolute',
            width: 4,
            height: 4,
            borderRadius: '50%',
            backgroundColor: color,
            boxShadow: `0 0 6px ${color}`,
          }}
        />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Animated tumbling die for the ritual
// ---------------------------------------------------------------------------

function RitualDie({
  finalValue,
  accentColor,
  size,
  isWinner,
  revealed,
}: {
  finalValue: number;
  accentColor: string;
  size: number;
  isWinner: boolean;
  revealed: boolean;
}) {
  const [displayValue, setDisplayValue] = useState<number | '?'>('?');
  const [isTumbling, setIsTumbling] = useState(false);
  const [showSparks, setShowSparks] = useState(false);

  useEffect(() => {
    if (!revealed) {
      setDisplayValue('?');
      return;
    }

    setIsTumbling(true);
    // By the clock, not by counting ticks: on a slow phone those come late, and
    // the winner would be named beside a number that is still tumbling.
    const landsAt = Date.now() + RITUAL_TUMBLE_MS;
    const interval = setInterval(() => {
      if (Date.now() >= landsAt) {
        clearInterval(interval);
        setDisplayValue(finalValue);
        setIsTumbling(false);
        setShowSparks(true);
      } else {
        setDisplayValue(Math.floor(Math.random() * 20) + 1);
      }
    }, RITUAL_TUMBLE_MS / RITUAL_TUMBLE_FRAMES);

    return () => clearInterval(interval);
  }, [revealed, finalValue]);

  return (
    <div style={{ position: 'relative', width: size, height: size, margin: '0 auto' }}>
      {/* Glow pulse behind die on landing */}
      <AnimatePresence>
        {!isTumbling && revealed && isWinner && (
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: [0.5, 1.6, 1.2], opacity: [0, 0.4, 0.15] }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
            style={{
              position: 'absolute',
              inset: -size * 0.3,
              borderRadius: '50%',
              background: `radial-gradient(circle, ${accentColor}40 0%, transparent 70%)`,
              pointerEvents: 'none',
            }}
          />
        )}
      </AnimatePresence>

      {/* Spark burst on landing */}
      {showSparks && <SparkBurst color={accentColor} size={size} />}

      {/* The die itself */}
      <motion.div
        animate={
          isTumbling
            ? {
                scale: [0.85, 1.1, 0.92, 1.06, 0.97, 1.02, 1],
                rotate: [-8, 12, -6, 4, -2, 1, 0],
              }
            : {
                scale: isWinner ? [1, 1.08, 1] : 1,
                rotate: 0,
              }
        }
        transition={
          isTumbling
            ? { duration: RITUAL_TUMBLE_MS / 1000, ease: 'easeOut' }
            : isWinner
              ? { duration: 0.4, ease: 'easeOut' }
              : { duration: 0.15 }
        }
        style={{
          filter: !isTumbling && revealed && isWinner
            ? `drop-shadow(0 0 16px ${accentColor}60) drop-shadow(0 4px 20px rgba(0,0,0,0.6))`
            : 'drop-shadow(0 4px 20px rgba(0,0,0,0.6))',
          transition: 'filter 0.4s ease',
        }}
      >
        <PregameD20 value={displayValue} size={size} accentColor={accentColor} />
      </motion.div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// SpectatorPregameView — keep exactly as-is from existing file
// ---------------------------------------------------------------------------

export function SpectatorPregameView({ game }: { game: any }) {
  const phase = game.pregamePhase;

  return (
    <div className="rounded-xl border border-border bg-card/95 backdrop-blur-sm p-8 sm:p-10 text-center max-w-md w-full">
      <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground font-cinzel">Spectating</p>
      <h2 className="text-2xl font-bold font-cinzel mt-2">
        {phase === 'rolling' && 'Rolling for First Player...'}
        {phase === 'choosing' && 'Choosing Who Goes First...'}
        {phase === 'revealing' && 'First Player Chosen'}
        {phase !== 'rolling' && phase !== 'choosing' && phase !== 'revealing' && 'Waiting for Players...'}
      </h2>

      {phase === 'rolling' && (
        <div className="mt-6 flex justify-center gap-8">
          <div className="w-16 h-16 rounded-xl border-2 border-border flex items-center justify-center text-2xl font-bold font-mono">
            {Number(game.rollResult0) || '?'}
          </div>
          <div className="flex items-center text-muted-foreground text-sm">vs</div>
          <div className="w-16 h-16 rounded-xl border-2 border-border flex items-center justify-center text-2xl font-bold font-mono">
            {Number(game.rollResult1) || '?'}
          </div>
        </div>
      )}

      {phase === 'choosing' && (
        <p className="mt-4 text-sm text-muted-foreground">
          Waiting for roll winner to choose...
        </p>
      )}

      {phase === 'revealing' && (
        <p className="mt-4 text-sm text-muted-foreground">
          Seat {Number(game.currentTurn) + 1} goes first. Game starting...
        </p>
      )}
    </div>
  );
}
