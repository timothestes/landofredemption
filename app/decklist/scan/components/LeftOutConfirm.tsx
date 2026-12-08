'use client';

import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DECK_COPY, leftOutLines } from '../copy';

interface Props {
  title: string;
  /** Rows the photo could not settle, and Lost Souls the photo showed that nobody picked. */
  other: number;
  lostSoulsShort: number;
  /** The hand-off's own word ("Open", "Generate"), and what it is called when Lost Souls are short. */
  go: string;
  anyway: string;
  onGo: () => void;
  onPickLostSouls: () => void;
  onClose: () => void;
}

const quiet = 'min-h-11 rounded-lg px-4 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none';
const primary = 'min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus:outline-none';

/**
 * Asked before a hand-off that leaves cards out. With Lost Souls short it says so and the main button is the
 * picker: a deck check sheet without them is the tool's worst result, and the count alone did not stop it.
 */
export default function LeftOutConfirm({ title, other, lostSoulsShort, go, anyway, onGo, onPickLostSouls, onClose }: Props) {
  const lines = leftOutLines(other, lostSoulsShort);
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <p className="text-sm text-muted-foreground">{[lines.souls, lines.other].filter(Boolean).join(' · ')}</p>
          <div className="mt-4 flex justify-end gap-2">
            {lines.souls ? (
              <>
                <button type="button" onClick={onGo} className={quiet}>{anyway}</button>
                <button type="button" onClick={onPickLostSouls} className={primary}>{DECK_COPY.pickLostSouls}</button>
              </>
            ) : (
              <>
                <button type="button" onClick={onClose} className={quiet}>Cancel</button>
                <button type="button" onClick={onGo} className={primary}>{go}</button>
              </>
            )}
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
