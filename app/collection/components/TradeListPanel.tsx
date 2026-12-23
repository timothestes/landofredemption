"use client";

import React, { useMemo, useState } from "react";
import CardImage from "../../decklist/card-search/components/CardImage";
import { foilSuffix } from "@/lib/cards/foil";
import UsernameModal from "../../decklist/my-decks/UsernameModal";
import TradeListToolbar from "../../trades/components/TradeListToolbar";
import { withCardInfo } from "../../trades/lib/cardInfo";
import {
  DEFAULT_TRADE_FILTERS,
  filterTradeItems,
  haveShortfall,
  keyOfItem,
  sellListText,
  spareHaves,
  splitTradeItems,
  tradeListText,
  totalCopies,
  MAX_TRADE_NOTE_LENGTH,
  type DisplayTradeItem,
  type TradeFilters,
  type TradeItem,
} from "../../trades/lib/tradeList";
import type { useTradeListState } from "../hooks/useTradeListState";

interface TradeListPanelProps {
  tradeList: ReturnType<typeof useTradeListState>;
  /** Owned quantities by name|set|imgFile, for the Haves sanity check. */
  quantities: Map<string, number>;
  /** Null until prices have loaded. */
  getPrice: ((key: string) => { price: number } | null) | null;
  onBrowseCards: () => void;
}

const LABEL = "text-[11px] font-medium uppercase tracking-[0.1em] text-muted-foreground";

export default function TradeListPanel({ tradeList, quantities, getPrice, onBrowseCards }: TradeListPanelProps) {
  const { items, isLoading, isShared, username, setUsername, putItem, putItems, setShared } = tradeList;
  const [showUsernameModal, setShowUsernameModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [filters, setFilters] = useState<TradeFilters>(DEFAULT_TRADE_FILTERS);
  const [copiedText, setCopiedText] = useState<"list" | "prices" | null>(null);
  const [showSpares, setShowSpares] = useState(false);
  const [keep, setKeep] = useState(1);
  const spares = useMemo(
    () => (showSpares ? spareHaves(quantities, keep, Array.from(items.values())) : []),
    [showSpares, quantities, keep, items]
  );

  const allItems = useMemo(() => withCardInfo(Array.from(items.values())), [items]);
  const visible = filterTradeItems(allItems, filters);
  const { priorityWants, wants, haves } = splitTradeItems(visible, filters.sort);
  const isFiltered = visible.length !== allItems.length;
  const shareUrl =
    username && typeof window !== "undefined" ? `${window.location.origin}/trades/${username}` : null;

  const toggleShared = async () => {
    const result = await setShared(!isShared);
    if (result.needsUsername) setShowUsernameModal(true);
  };

  const copyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked; the link is visible to copy by hand.
    }
  };

  const copyText = async (which: "list" | "prices") => {
    const url = isShared ? shareUrl : null;
    const text =
      which === "prices"
        ? sellListText(username, allItems, url, (key) => getPrice?.(key)?.price ?? null)
        : tradeListText(username, allItems, url);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedText(which);
      setTimeout(() => setCopiedText(null), 1500);
    } catch {
      // Clipboard blocked.
    }
  };

  if (isLoading) {
    return <p className="text-sm text-muted-foreground py-8">Loading your trade list…</p>;
  }

  return (
    <div className="max-w-4xl">
      {/* Sharing */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border/60 pb-4 mb-2">
        <button
          onClick={toggleShared}
          role="switch"
          aria-checked={isShared}
          className="inline-flex items-center gap-2 min-h-11 text-sm"
        >
          <span
            className={`relative inline-block h-5 w-9 rounded-full transition-colors ${
              isShared ? "bg-primary" : "bg-foreground/20"
            }`}
          >
            <span
              className={`absolute left-0 top-0.5 h-4 w-4 rounded-full bg-background transition-transform ${
                isShared ? "translate-x-[18px]" : "translate-x-0.5"
              }`}
            />
          </span>
          <span className="font-medium">{isShared ? "Public" : "Private"}</span>
        </button>
        {isShared && shareUrl ? (
          <>
            <span className="text-sm text-muted-foreground truncate max-w-full">{shareUrl}</span>
            <div className="flex items-center gap-2">
              <button
                onClick={copyLink}
                className="px-3 py-1.5 text-sm border border-border rounded-lg hover:bg-muted"
              >
                {copied ? "Copied" : "Copy link"}
              </button>
              <a
                href={`/trades/${username}`}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 text-sm border border-border rounded-lg hover:bg-muted"
              >
                View page
              </a>
            </div>
          </>
        ) : (
          <span className="text-sm text-muted-foreground">
            Make it public to get a link anyone can view.
          </span>
        )}
      </div>

      {/* Bulk tools */}
      <div className="flex flex-wrap items-center gap-2 mt-3">
        <button
          onClick={() => setShowSpares((v) => !v)}
          aria-expanded={showSpares}
          className="px-3 py-1.5 text-sm border border-border rounded-lg hover:bg-muted"
        >
          Add my spares to Haves
        </button>
        <button
          onClick={() => copyText("list")}
          disabled={items.size === 0}
          title="Copy a plain-text list to paste into Facebook, Discord, etc."
          className="px-3 py-1.5 text-sm border border-border rounded-lg hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {copiedText === "list" ? "Copied" : "Copy as text"}
        </button>
        <button
          onClick={() => copyText("prices")}
          disabled={!getPrice || !allItems.some((i) => i.kind === "have")}
          title="Copy your Haves with Your Turn Games prices, for selling."
          className="px-3 py-1.5 text-sm border border-border rounded-lg hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {copiedText === "prices" ? "Copied" : "Copy Haves with prices"}
        </button>
      </div>
      {showSpares && (
        <div className="mt-3 rounded-md border border-border bg-muted/40 px-3 py-3 text-sm">
          <label className="inline-flex flex-wrap items-center gap-2">
            Add every printing I own more than
            <input
              type="number"
              min={0}
              max={20}
              value={keep}
              onChange={(e) => setKeep(Math.max(0, Math.min(20, parseInt(e.target.value, 10) || 0)))}
              className="w-14 rounded-md border border-border bg-background px-2 py-1 text-center text-sm"
              aria-label="Copies to keep"
            />
            {keep === 1 ? "copy" : "copies"} of, offering the extras.
          </label>
          <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
            {spares.length === 0
              ? "No spares found."
              : `${spares.length} cards (${totalCopies(spares)} copies). Printings already in Haves are skipped.`}
          </p>
          <div className="mt-2 flex gap-2">
            <button
              onClick={() => {
                putItems(spares);
                setShowSpares(false);
              }}
              disabled={spares.length === 0}
              className="px-3 py-1.5 text-sm font-medium bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Add {spares.length || ""} to Haves
            </button>
            <button onClick={() => setShowSpares(false)} className="px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground">
              Cancel
            </button>
          </div>
        </div>
      )}

      {items.size === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <p className="mb-2 font-medium text-foreground">Your trade list is empty.</p>
          <p className="text-sm mb-4">
            In Cards, tap any card&apos;s image, then choose <span className="font-medium text-foreground">Want</span> or{" "}
            <span className="font-medium text-foreground">Have</span>.
          </p>
          <button
            onClick={onBrowseCards}
            className="px-4 py-2 text-sm font-medium bg-primary text-primary-foreground rounded-lg hover:bg-primary/90"
          >
            Browse cards
          </button>
        </div>
      ) : (
        <>
          <div className="mt-4">
            <TradeListToolbar items={allItems} filters={filters} onChange={setFilters} />
            {isFiltered && (
              <p className="mt-2 text-xs text-muted-foreground tabular-nums">
                Showing {visible.length} of {allItems.length} cards
              </p>
            )}
          </div>
          {priorityWants.length > 0 && (
            <TradeSection
              title="Priority wants"
              highlight
              items={priorityWants}
              quantities={quantities}
              onChange={putItem}
              emptyText=""
            />
          )}
          <TradeSection
            title="Wants"
            items={wants}
            quantities={quantities}
            onChange={putItem}
            emptyText={isFiltered ? "No Wants match." : "No Wants yet."}
          />
          <TradeSection
            title="Haves"
            items={haves}
            quantities={quantities}
            onChange={putItem}
            emptyText={isFiltered ? "No Haves match." : "No Haves yet."}
          />
        </>
      )}

      {showUsernameModal && (
        <UsernameModal
          onClose={() => setShowUsernameModal(false)}
          onSuccess={async (name) => {
            setShowUsernameModal(false);
            setUsername(name);
            await setShared(true);
          }}
        />
      )}
    </div>
  );
}

function TradeSection({
  title,
  highlight = false,
  items,
  quantities,
  onChange,
  emptyText,
}: {
  title: string;
  highlight?: boolean;
  items: DisplayTradeItem[];
  quantities: Map<string, number>;
  onChange: (item: TradeItem) => void;
  emptyText: string;
}) {
  return (
    <section className="mt-6">
      <h2
        className={`${LABEL} border-b pb-1.5 ${
          highlight ? "text-primary border-primary/50" : "border-border/60"
        }`}
      >
        {highlight && "★ "}
        {title} · <span className="tabular-nums">{totalCopies(items)}</span>
      </h2>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground py-3">{emptyText}</p>
      ) : (
        <ul className="divide-y divide-border/60">
          {items.map((item) => (
            <TradeRow
              key={keyOfItem(item)}
              item={item}
              owned={quantities.get(`${item.cardName}|${item.cardSet}|${item.cardImgFile}`) || 0}
              onChange={onChange}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function TradeRow({
  item,
  owned,
  onChange,
}: {
  item: DisplayTradeItem;
  owned: number;
  onChange: (item: TradeItem) => void;
}) {
  const shortfall = haveShortfall(item, owned);
  const [note, setNote] = useState(item.note);

  return (
    <li className="flex gap-3 py-3">
      <div className="w-14 shrink-0">
        <CardImage imgFile={item.cardImgFile} alt={item.cardName} sizes="56px" />
      </div>
      <div className="flex-1 min-w-0 flex flex-col gap-1.5">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <p className="text-sm font-medium truncate">{item.cardName}</p>
          <p className="text-xs text-muted-foreground truncate">
            {item.anyVersion ? "Any printing" : `${item.setName}${foilSuffix(item.cardImgFile)}`}
            {item.rarity && ` · ${item.rarity}`}
          </p>
        </div>
        <input
          type="text"
          value={note}
          maxLength={MAX_TRADE_NOTE_LENGTH}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => note !== item.note && onChange({ ...item, note })}
          placeholder="Add a note (optional)"
          aria-label={`Note for ${item.cardName}`}
          className="w-full rounded-md border border-border bg-background px-2 py-1 text-sm"
        />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {item.kind === "want" && (
            <button
              onClick={() => onChange({ ...item, priority: !item.priority })}
              aria-pressed={item.priority}
              className={`inline-flex items-center gap-1 text-xs ${
                item.priority ? "text-primary font-medium" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {item.priority ? "★ Priority" : "☆ Mark priority"}
            </button>
          )}
          {item.kind === "want" && (
            <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={item.anyVersion}
                onChange={(e) => onChange({ ...item, anyVersion: e.target.checked })}
                className="rounded border-border"
              />
              Any printing is fine
            </label>
          )}
          {shortfall > 0 && (
            <span className="text-xs text-amber-600 dark:text-amber-400">
              Your collection has {owned} of this printing
            </span>
          )}
        </div>
      </div>
      <div className="flex flex-col items-end justify-between gap-2 shrink-0">
        <div className="flex items-stretch gap-1">
          <button
            onClick={() => onChange({ ...item, quantity: item.quantity - 1 })}
            className="w-9 h-9 text-base border border-border rounded-md hover:bg-muted"
            aria-label={`One fewer ${item.cardName}`}
          >
            −
          </button>
          <span className="w-7 self-center text-center text-sm font-semibold tabular-nums">
            {item.quantity}
          </span>
          <button
            onClick={() => onChange({ ...item, quantity: item.quantity + 1 })}
            className="w-9 h-9 text-base border border-border rounded-md hover:bg-muted"
            aria-label={`One more ${item.cardName}`}
          >
            +
          </button>
        </div>
        <button
          onClick={() => onChange({ ...item, quantity: 0 })}
          className="text-xs text-muted-foreground hover:text-red-600 dark:hover:text-red-400"
        >
          Remove
        </button>
      </div>
    </li>
  );
}
