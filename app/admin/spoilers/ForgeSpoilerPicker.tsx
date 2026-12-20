"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
import {
  loadForgeSpoilerCardsAction,
  loadForgeSpoilerSetsAction,
  spoilForgeCardsAction,
  type ForgeSpoilerCard,
  type ForgeSpoilerSet,
} from "./forgeActions";

// Cards per server call: small enough to report progress, big enough to finish a set fast.
const BATCH = 10;

function todayIso(): string {
  return new Date().toISOString().split("T")[0];
}

export default function ForgeSpoilerPicker({ onSpoiled }: { onSpoiled: () => void }) {
  const [sets, setSets] = useState<ForgeSpoilerSet[] | null>(null);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [setId, setSetId] = useState("");
  const [setName, setSetName] = useState("");
  const [spoilDate, setSpoilDate] = useState(todayIso);
  const [cards, setCards] = useState<ForgeSpoilerCard[] | null>(null);
  const [loadingCards, setLoadingCards] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [failures, setFailures] = useState<{ name: string; error: string }[]>([]);

  useEffect(() => {
    loadForgeSpoilerSetsAction().then((res) => {
      setSets(res.sets);
      setAccessError(res.error ?? null);
    });
  }, []);

  const loadCards = async (id: string) => {
    setLoadingCards(true);
    const res = await loadForgeSpoilerCardsAction(id);
    setCards(res.cards);
    setAccessError(res.error ?? null);
    setLoadingCards(false);
  };

  const chooseSet = (id: string) => {
    setSetId(id);
    setSelected(new Set());
    setMessage(null);
    setFailures([]);
    setCards(null);
    const set = sets?.find((s) => s.id === id);
    setSetName(set?.spoilerSetName ?? "");
    if (id) loadCards(id);
  };

  const available = useMemo(() => (cards ?? []).filter((c) => !c.spoiled), [cards]);
  const spoiledCount = (cards?.length ?? 0) - available.length;
  const running = progress !== null;

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const spoil = async () => {
    const ids = available.filter((c) => selected.has(c.forgeCardId)).map((c) => c.forgeCardId);
    if (ids.length === 0 || !setName.trim()) return;
    const names = new Map((cards ?? []).map((c) => [c.forgeCardId, c.name]));
    setMessage(null);
    setFailures([]);
    setProgress({ done: 0, total: ids.length });

    let spoiled = 0;
    const failed: { name: string; error: string }[] = [];
    for (let i = 0; i < ids.length; i += BATCH) {
      const batch = ids.slice(i, i + BATCH);
      const res = await spoilForgeCardsAction({ setId, forgeCardIds: batch, setName, spoilDate });
      if (res.error) {
        for (const id of batch) failed.push({ name: names.get(id) ?? id, error: res.error });
      }
      for (const r of res.results) {
        if (r.ok && !r.skipped) spoiled++;
        if (!r.ok) failed.push({ name: names.get(r.forgeCardId) ?? r.forgeCardId, error: r.error ?? "Failed" });
      }
      setProgress({ done: Math.min(i + BATCH, ids.length), total: ids.length });
    }

    setProgress(null);
    setSelected(new Set());
    setFailures(failed);
    setMessage(`Spoiled ${spoiled} card${spoiled === 1 ? "" : "s"}.`);
    await loadCards(setId);
    onSpoiled();
  };

  if (sets === null) return null;

  return (
    <div className="mb-8 border border-border rounded-lg p-5 bg-card">
      <h2 className="text-base font-semibold">Add from the Forge</h2>
      <p className="text-sm text-muted-foreground mt-1 mb-3">
        Copies each card&apos;s finished image from a Forge set. Cards already spoiled are greyed out.
      </p>

      {accessError ? (
        <p className="text-sm text-muted-foreground">{accessError}</p>
      ) : sets.length === 0 ? (
        <p className="text-sm text-muted-foreground">No Forge set has cards with finished images yet.</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-xs text-muted-foreground space-y-1">
              <span>Forge set</span>
              <select
                value={setId}
                onChange={(e) => chooseSet(e.target.value)}
                disabled={running}
                className="w-full h-10 rounded-md border-2 border-input bg-background px-3 text-sm text-foreground"
              >
                <option value="">Choose a set</option>
                {sets.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.cardCount})
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-muted-foreground space-y-1">
              <span>Set name on the spoilers page</span>
              <Input value={setName} onChange={(e) => setSetName(e.target.value)} disabled={running || !setId} />
            </label>
            <label className="text-xs text-muted-foreground space-y-1">
              <span>Spoil date</span>
              <Input
                type="date"
                value={spoilDate}
                onChange={(e) => setSpoilDate(e.target.value)}
                disabled={running || !setId}
              />
            </label>
          </div>
          {setId && spoilDate > todayIso() && (
            <p className="text-xs text-muted-foreground mt-2">Hidden on the spoilers page until {spoilDate}.</p>
          )}

          {loadingCards && (
            <div className="flex justify-center py-8">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-muted-foreground" />
            </div>
          )}

          {cards && !loadingCards && (
            <div className="mt-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <p className="text-sm text-muted-foreground">
                  {selected.size} of {available.length} selected
                  {spoiledCount > 0 && ` · ${spoiledCount} already spoiled`}
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={running || available.length === 0}
                    onClick={() => setSelected(new Set(available.map((c) => c.forgeCardId)))}
                  >
                    Select all
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={running || selected.size === 0}
                    onClick={() => setSelected(new Set())}
                  >
                    Clear
                  </Button>
                  <Button size="sm" disabled={running || selected.size === 0 || !setName.trim()} onClick={spoil}>
                    {progress
                      ? `Spoiling ${progress.done} of ${progress.total}…`
                      : `Spoil ${selected.size} card${selected.size === 1 ? "" : "s"}`}
                  </Button>
                </div>
              </div>

              {message && <p className="text-sm text-green-600 dark:text-green-400 mb-2">{message}</p>}
              {failures.length > 0 && (
                <div className="text-sm text-red-500 mb-3">
                  <p>{failures.length} card{failures.length === 1 ? "" : "s"} failed:</p>
                  <ul className="list-disc pl-5">
                    {failures.map((f, i) => (
                      <li key={i}>
                        {f.name}: {f.error}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-8 gap-2 max-h-[560px] overflow-y-auto">
                {cards.map((card) => {
                  const isSelected = selected.has(card.forgeCardId);
                  return (
                    <button
                      key={card.forgeCardId}
                      type="button"
                      disabled={card.spoiled || running}
                      onClick={() => toggle(card.forgeCardId)}
                      aria-pressed={isSelected}
                      title={card.spoiled ? `${card.name}: already spoiled` : card.name}
                      className={`text-left rounded-md p-1 border-2 transition-colors ${
                        isSelected ? "border-primary bg-primary/5" : "border-transparent hover:border-border"
                      } ${card.spoiled ? "opacity-40 cursor-not-allowed" : ""}`}
                    >
                      <div className="relative aspect-[5/7] rounded overflow-hidden bg-muted">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={card.thumbUrl}
                          alt={card.name}
                          loading="lazy"
                          className="w-full h-full object-contain"
                        />
                        <input
                          type="checkbox"
                          readOnly
                          tabIndex={-1}
                          checked={isSelected}
                          disabled={card.spoiled}
                          className="absolute top-1 left-1 rounded border-input pointer-events-none"
                        />
                      </div>
                      <p className="mt-1 text-[11px] leading-tight truncate">
                        {card.number && <span className="text-muted-foreground">{card.number} · </span>}
                        {card.name}
                      </p>
                      {card.spoiled && <p className="text-[10px] text-muted-foreground">Spoiled</p>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
