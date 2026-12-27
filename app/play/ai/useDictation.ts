'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** The part of the browser's speech recognition used here. TypeScript does not know it. */
interface Recognition {
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

const recognizer = () => {
  const w = window as unknown as Record<string, (new () => Recognition) | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

/** `heard` added to what was already written. */
export const withSpeech = (written: string, heard: string) =>
  [written.trimEnd(), heard.trim()].filter(Boolean).join(' ');

/**
 * Speaking instead of typing, with the browser's own speech recognition.
 * `supported` is false where there is none (Firefox): show no button then.
 */
export function useDictation(text: string, setText: (text: string) => void) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  /** The browser has no microphone to use, or was not allowed to. */
  const [blocked, setBlocked] = useState(false);
  const running = useRef<Recognition | null>(null);
  const written = useRef(text);
  written.current = text;

  useEffect(() => {
    setSupported(!!recognizer());
    return () => {
      const old = running.current;
      running.current = null;
      old?.abort();
    };
  }, []);

  /** The last words may still come in, unless what is written now has to stay as it is. */
  const stop = useCallback((keep?: 'as written') => {
    const old = running.current;
    if (!old) return;
    running.current = null;
    setListening(false);
    if (keep) old.onresult = null;
    old.stop();
  }, []);

  const start = useCallback(() => {
    const Recognizer = recognizer();
    if (!Recognizer) return;
    const r = new Recognizer();
    r.interimResults = true;
    let before = written.current;
    let failed = false;
    r.onresult = ({ results }) => setText(withSpeech(before, Array.from(results, (x) => x[0].transcript).join('')));
    r.onerror = ({ error }) => {
      failed = true;
      if (error !== 'no-speech' && error !== 'aborted') setBlocked(true);
    };
    // It ends after each sentence, and goes on until they stop it or say nothing more.
    r.onend = () => {
      if (running.current !== r) return;
      if (failed) {
        running.current = null;
        setListening(false);
        return;
      }
      before = written.current;
      r.start();
    };
    running.current = r;
    setBlocked(false);
    setListening(true);
    r.start();
  }, [setText]);

  return { supported, listening, blocked, start, stop };
}
