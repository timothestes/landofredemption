"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { TournamentName } from "@/components/tournament/TournamentName";
import UsernameModal from "@/app/decklist/my-decks/UsernameModal";
import { acceptJudgeInviteAction, getJudgeInviteAction } from "./actions";
import {
  INVITE_STORAGE_KEY,
  JUDGE_INVITE_PATH,
  inviteTokenStaysStored,
  pickInviteToken,
  type JudgeInvitePreview,
  type JudgeInviteState,
} from "@/lib/tournament/judgeInvites";

const KICKER = "text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground";
const H1 = "text-xl font-bold sm:text-2xl";
const BODY = "mt-3 text-sm text-foreground";
const MUTED = "mt-2 text-sm text-muted-foreground";
const SIGN_IN = `/sign-in?redirectTo=${encodeURIComponent(JUDGE_INVITE_PATH)}`;
const SIGN_UP = `/sign-up?redirectTo=${encodeURIComponent(JUDGE_INVITE_PATH)}`;

const STATES = new Set<string>([
  "ok",
  "signed_out",
  "dead",
  "ended",
  "is_host",
  "already_judge",
  "blocked",
  "is_player",
  "full",
]);
const isState = (value: unknown): value is JudgeInviteState => typeof value === "string" && STATES.has(value);

/** The router can drop a server action and its promise never settles: after 15 s it counts as failed. */
function withDeadline<T>(promise: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), 15_000);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function forgetToken() {
  try {
    localStorage.removeItem(INVITE_STORAGE_KEY);
  } catch {
    // Storage refused: nothing was kept.
  }
}

type Screen =
  | { kind: "loading" }
  | { kind: "incomplete" }
  | { kind: "failed" }
  | { kind: "invite"; invite: JudgeInvitePreview };

const SIGNED_OUT: JudgeInvitePreview = {
  state: "signed_out",
  eventName: null,
  tournamentId: null,
  hasUsername: false,
  eventStarted: false,
};

/** The judge invite page (design 2026-12-06 §6.6). The token never leaves this page except in a server action body. */
export default function JudgeInvite({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  const token = useRef<string | null>(null);
  const started = useRef(false);
  const [screen, setScreen] = useState<Screen>({ kind: "loading" });
  const [joining, setJoining] = useState(false);
  const [acceptFailed, setAcceptFailed] = useState(false);
  const [askUsername, setAskUsername] = useState(false);
  const [chosenUsername, setChosenUsername] = useState<string | null>(null);

  const show = useCallback((invite: JudgeInvitePreview) => {
    if (!inviteTokenStaysStored(invite.state)) forgetToken();
    setScreen({ kind: "invite", invite });
  }, []);

  const open = useCallback(async () => {
    const t = token.current;
    if (!t) return;
    setScreen({ kind: "loading" });
    try {
      const res = await withDeadline(getJudgeInviteAction(t));
      if (res.success !== true || !res.invite) throw new Error(res.error);
      show(res.invite);
    } catch {
      setScreen({ kind: "failed" });
    }
  }, [show]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(INVITE_STORAGE_KEY);
    } catch {
      // Storage refused (private mode): only a fragment can carry the token.
    }
    // From href, not location.hash: a bare "#" (a link copied without its token) reads as "" there, and would let
    // an older stored token stand in for the link just opened.
    const href = window.location.href;
    const hashAt = href.indexOf("#");
    const picked = pickInviteToken(hashAt === -1 ? "" : href.slice(hashAt), stored, Date.now());
    try {
      if (picked.store) localStorage.setItem(INVITE_STORAGE_KEY, picked.store);
      else localStorage.removeItem(INVITE_STORAGE_KEY);
    } catch {
      // The token still works on this page load; it just won't survive a sign-in.
    }
    // Off the address bar, so it isn't left in a screenshot or a copied URL.
    window.history.replaceState(null, "", JUDGE_INVITE_PATH);
    token.current = picked.token;
    if (!picked.token) setScreen({ kind: "incomplete" });
    else if (!signedIn) setScreen({ kind: "invite", invite: SIGNED_OUT });
    else void open();
  }, [signedIn, open]);

  const accept = async () => {
    const t = token.current;
    if (!t || joining || screen.kind !== "invite") return;
    const current = screen.invite;
    setJoining(true);
    setAcceptFailed(false);
    try {
      const res = await withDeadline(acceptJudgeInviteAction(t));
      if (res.success === true && res.tournamentId) {
        forgetToken();
        router.replace(`/tracker/tournaments/${res.tournamentId}/judge`);
        return; // Stays on "Joining…" until the judge view replaces this page.
      }
      // Another tab removed them, the host ended the event, or the session lapsed: show that state.
      if (res.error === "needs_username") show({ ...current, state: "ok", hasUsername: false });
      else if (isState(res.error)) show({ ...current, state: res.error, tournamentId: null });
      else setAcceptFailed(true);
    } catch {
      setAcceptFailed(true);
    }
    setJoining(false);
  };

  const notNow = () => {
    forgetToken();
    router.push("/");
  };

  const usernameChosen = (name: string) => {
    setAskUsername(false);
    setChosenUsername(name);
    setScreen((s) => (s.kind === "invite" ? { kind: "invite", invite: { ...s.invite, hasUsername: true } } : s));
  };

  const eventHeading = (name: string | null) => (
    <header className="space-y-1">
      <p className={KICKER}>Judge invite</p>
      <h1 className={H1}>{name ? <TournamentName name={name} /> : "Judge invite"}</h1>
    </header>
  );

  const acceptError = acceptFailed && (
    <p role="alert" className="mt-3 text-sm text-destructive">
      Couldn&apos;t make you a judge. Try again.
    </p>
  );

  let content: React.ReactNode;
  if (screen.kind === "loading") {
    content = <p className="text-sm text-muted-foreground">Opening the invite…</p>;
  } else if (screen.kind === "incomplete") {
    content = (
      <>
        <h1 className={H1}>This invite link is incomplete</h1>
        <p className={MUTED}>
          Open the link again from the message the host sent you. You may need to sign in once more. If you copied
          the link, make sure you copied all of it.
        </p>
      </>
    );
  } else if (screen.kind === "failed") {
    content = (
      <>
        <h1 className={H1}>Couldn&apos;t open the invite</h1>
        <p className={MUTED}>Check your connection and try again.</p>
        <Button variant="outline" className="mt-4 min-h-11" onClick={() => void open()}>
          Try again
        </Button>
      </>
    );
  } else {
    const { state, eventName, tournamentId, hasUsername, eventStarted } = screen.invite;
    switch (state) {
      case "signed_out":
        content = (
          <>
            <h1 className={H1}>Judge invite</h1>
            <p className={MUTED}>Sign in or create an account to open this judge invite.</p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <Button asChild className="min-h-11">
                <Link href={SIGN_IN}>Sign in</Link>
              </Button>
              <Button asChild variant="outline" className="min-h-11">
                <Link href={SIGN_UP}>Create an account</Link>
              </Button>
            </div>
          </>
        );
        break;
      case "ok":
        content = (
          <>
            {eventHeading(eventName)}
            <p className={BODY}>
              You&apos;re invited to judge this event. Judges see every player&apos;s submitted decklist, its deck
              check result and the PDF. They can&apos;t change anything. The host can remove you at any time.
            </p>
            {!eventStarted && (
              <p className={BODY}>
                You&apos;ll see the lists once the event starts, unless the host lets you in sooner.
              </p>
            )}
            <p className={MUTED}>
              {hasUsername
                ? "The host will see your username."
                : "Choose a username first, so the host can see who joined."}
            </p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-center">
              {hasUsername ? (
                <Button className="min-h-11" disabled={joining} onClick={() => void accept()}>
                  {joining ? "Joining…" : "Become a judge"}
                </Button>
              ) : (
                <Button className="min-h-11" onClick={() => setAskUsername(true)}>
                  Choose a username
                </Button>
              )}
              <button
                type="button"
                onClick={notNow}
                className="min-h-11 px-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                Not now
              </button>
            </div>
            {acceptError}
          </>
        );
        break;
      case "already_judge":
        content = (
          <>
            {eventHeading(eventName)}
            <p className={BODY}>You&apos;re already a judge for this event.</p>
            <Button className="mt-5 min-h-11" disabled={joining} onClick={() => void accept()}>
              {joining ? "Opening…" : "Open the judge view"}
            </Button>
            {acceptError}
          </>
        );
        break;
      case "is_host":
        content = (
          <>
            {eventHeading(eventName)}
            <p className={BODY}>You&apos;re the host of this event, so you already see every list.</p>
            {tournamentId && (
              <Button asChild className="mt-5 min-h-11">
                <Link href={`/tracker/tournaments/${tournamentId}`}>Open the event</Link>
              </Button>
            )}
          </>
        );
        break;
      case "blocked":
        content = (
          <>
            {eventHeading(eventName)}
            <p className={BODY}>
              The host removed you from this event&apos;s judges. Ask them if they want to add you again.
            </p>
          </>
        );
        break;
      case "is_player":
        content = (
          <>
            {eventHeading(eventName)}
            <p className={BODY}>
              You&apos;re playing in this event, so this invite can&apos;t make you a judge. Ask the host to add you
              by your username. They&apos;ll see a warning and can add you anyway.
            </p>
            {chosenUsername ? (
              <p className={MUTED}>Ask the host to add @{chosenUsername}.</p>
            ) : (
              !hasUsername && (
                <>
                  <p className={MUTED}>You don&apos;t have a username yet.</p>
                  <Button className="mt-5 min-h-11" onClick={() => setAskUsername(true)}>
                    Choose a username
                  </Button>
                </>
              )
            )}
          </>
        );
        break;
      case "full":
        content = (
          <>
            {eventHeading(eventName)}
            <p className={BODY}>This event already has 20 judges. Ask the host if they still need you.</p>
          </>
        );
        break;
      case "ended":
        content = (
          <>
            {eventHeading(eventName)}
            <p className={BODY}>
              This event has ended, so its invite link no longer works. Ask the host to add you by username.
            </p>
          </>
        );
        break;
      default:
        content = (
          <>
            <h1 className={H1}>This invite doesn&apos;t work anymore</h1>
            <p className={MUTED}>The host may have reset or turned off the link. Ask them for a new one.</p>
            <Button asChild variant="outline" className="mt-5 min-h-11">
              <Link href="/tracker/tournaments">Your tournaments</Link>
            </Button>
          </>
        );
    }
  }

  return (
    <main className="mx-auto w-full max-w-md px-4 py-10 sm:px-5">
      {content}
      {askUsername && (
        <UsernameModal
          description="Judges and hosts see your username. It also shows on any deck you make public."
          onClose={() => setAskUsername(false)}
          onSuccess={usernameChosen}
        />
      )}
    </main>
  );
}
