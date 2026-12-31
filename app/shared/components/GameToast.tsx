'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { overBoard } from '@/app/shared/layout/boardArea';

interface Toast {
  id: number;
  message: string;
  durationMs: number;
  /** Verbatim player-authored text (a chat message) rather than game chrome.
   *  Cinzel is an all-caps display serif — fine for "Deck is empty", but it
   *  renders someone's sentence as SHOUTING, and `nowrap` runs a long one off
   *  both edges of a phone. */
  verbatim?: boolean;
}

let toastId = 0;
const listeners: ((toast: Toast) => void)[] = [];
const clearListeners: (() => void)[] = [];

export function showGameToast(message: string, durationMs = 2500, opts?: { verbatim?: boolean }) {
  const toast: Toast = { id: ++toastId, message, durationMs, verbatim: opts?.verbatim };
  listeners.forEach(fn => fn(toast));
}

export function clearGameToasts() {
  clearListeners.forEach(fn => fn());
}

/** `inParent`: over the middle of the element it lies in, for a panel that shows its own messages. */
export function GameToastContainer({ inParent = false }: { inParent?: boolean }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  useEffect(() => {
    const handler = (toast: Toast) => {
      setToasts(prev => [...prev, toast]);
      setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== toast.id));
      }, toast.durationMs);
    };
    const clearHandler = () => setToasts([]);
    listeners.push(handler);
    clearListeners.push(clearHandler);
    return () => {
      const idx = listeners.indexOf(handler);
      if (idx >= 0) listeners.splice(idx, 1);
      const cidx = clearListeners.indexOf(clearHandler);
      if (cidx >= 0) clearListeners.splice(cidx, 1);
    };
  }, []);

  return (
    <div
      style={{
        ...overBoard(),
        ...(inParent && { position: 'absolute', left: 0, right: 0, paddingTop: 0 }),
        zIndex: 900,
        flexDirection: 'column-reverse',
        gap: 8,
      }}
    >
      <AnimatePresence>
        {toasts.map(toast => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            style={{
              background: 'var(--gf-bg)',
              border: '1px solid var(--gf-border)',
              borderRadius: 6,
              padding: '10px 18px',
              color: 'var(--gf-text-bright)',
              fontSize: 14,
              fontFamily: toast.verbatim
                ? 'var(--font-geist-sans, system-ui, sans-serif)'
                : 'var(--font-cinzel), Georgia, serif',
              boxShadow: '0 4px 16px rgba(0,0,0,0.5)',
              whiteSpace: toast.verbatim ? 'pre-wrap' : 'nowrap',
              maxWidth: toast.verbatim ? 'min(78vw, 460px)' : undefined,
              wordBreak: toast.verbatim ? 'break-word' : undefined,
              textAlign: toast.verbatim ? 'left' : undefined,
            }}
          >
            {toast.message}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
