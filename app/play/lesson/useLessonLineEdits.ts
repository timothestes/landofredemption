// The site owner's rewordings of a lesson's lines (app/learn/lessons/lineEdits.ts),
// read once when the lesson opens. The lesson waits for them before Tim says
// a word, alongside his frames; when they are slow or can't be read, the
// lesson goes on with the script's own words and keeps them for this visit,
// so a line already on screen never changes under the learner.

import { useEffect, useState } from 'react';
import { createClient } from '@/utils/supabase/client';
import type { LineEdits } from '@/app/learn/lessons/lineEdits';

/** How long the lesson waits for the edits before it starts without them. */
export const LINE_EDITS_WAIT_MS = 2500;

const NONE: LineEdits = new Map();

/** The lesson's edits once read (empty when there are none, or they couldn't be read); null until then. */
export function useLessonLineEdits(lessonId: string): LineEdits | null {
  const [edits, setEdits] = useState<LineEdits | null>(null);
  useEffect(() => {
    let settled = false;
    const settle = (value: LineEdits) => {
      if (settled) return;
      settled = true;
      setEdits(value);
    };
    const giveUp = setTimeout(() => settle(NONE), LINE_EDITS_WAIT_MS);
    createClient()
      .from('lesson_line_edits')
      .select('original, text')
      .eq('lesson_id', lessonId)
      .then(
        ({ data, error }) => {
          if (error || !data) return settle(NONE);
          settle(new Map(data.map((row: { original: string; text: string }) => [row.original, row.text])));
        },
        () => settle(NONE),
      );
    return () => {
      settled = true;
      clearTimeout(giveUp);
    };
  }, [lessonId]);
  return edits;
}
