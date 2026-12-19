"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { loadPublicDecksAction, loadPublicFoldersAction, loadGlobalTagsAction, loadCardSuggestionsAction, copyPublicDeckAction, loadPublicDeckAction, LoadPublicDecksParams, SharedFolder } from "../actions";
import { GoldfishButton } from "../../goldfish/components/GoldfishButton";
import GeneratePDFModal from "../card-search/components/GeneratePDFModal";
import GenerateDeckImageModal from "../card-search/components/GenerateDeckImageModal";
import { Deck } from "../card-search/types/deck";
import { Card } from "../card-search/utils";
import { getCardImageUrlOrNull as getCardImageUrl } from '../../shared/utils/cardImageUrl';
import { normalizeFormat, getFormatDef } from "@/lib/formats";
import { TrophyIcon, getPlacementLabel } from "@/components/trophy-icon";
import { shortTournamentName } from "@/utils/tournament/displayName";
import {
  parseCardCount, rangeFromDraft, draftFromRange, cardCountLabel, EMPTY_RANGE,
  CardCountRange, CardCountDraft, CardCountMode,
} from "./cardCountFilter";
import { paragonImageUrl } from "@/lib/paragons";

interface DeckTag { id: string; name: string; color: string; }

interface TournamentInfo {
  tournament_name: string;
  placement: number | null;
  deck_format: string | null;
  participant_count: number;
}

export interface PublicDeck {
  id: string;
  name: string;
  description?: string;
  format?: string;
  paragon?: string;
  card_count?: number;
  view_count?: number;
  preview_card_1?: string | null;
  preview_card_2?: string | null;
  user_id?: string;
  username?: string | null;
  created_at: string;
  updated_at: string;
  tags?: DeckTag[];
  total_price?: number | null;
  budget_price?: number | null;
  tournament?: TournamentInfo | null;
  is_legal?: boolean | null;
}

function getContrastColor(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.55 ? "#1f2937" : "#ffffff";
}

function formatDeckType(format?: string): string {
  return getFormatDef(format).id;
}

const FORMAT_CHIP = "inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs font-semibold tracking-wide text-muted-foreground";

function timeAgo(dateString: string): string {
  const now = new Date();
  const date = new Date(dateString);
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return "today";
  if (diffDays === 1) return "yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;
  const weeks = Math.floor(diffDays / 7);
  if (diffDays < 30) return `${weeks} ${weeks === 1 ? "week" : "weeks"} ago`;
  const months = Math.floor(diffDays / 30);
  if (diffDays < 365) return `${months} ${months === 1 ? "month" : "months"} ago`;
  const years = Math.floor(diffDays / 365);
  return `${years} ${years === 1 ? "year" : "years"} ago`;
}

const PAGE_SIZE = 24;

// 50 is the T1 floor; 57 and 63 are the next Lost Soul breakpoints (every
// 7 cards adds a soul); 100 is the T2 floor.
const QUICK_CARD_COUNTS = [50, 57, 63, 100];

function getPageNumbers(current: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: (number | "…")[] = [1];
  if (current > 3) pages.push("…");
  for (let p = Math.max(2, current - 1); p <= Math.min(total - 1, current + 1); p++) {
    pages.push(p);
  }
  if (current < total - 2) pages.push("…");
  pages.push(total);
  return pages;
}

interface Props {
  initialDecks: PublicDeck[];
  initialCount: number;
  /** Public shared folders (unfiltered); refetched when a username filter is set. */
  initialFolders?: SharedFolder[];
  currentUserId?: string;
  showTournamentFilter?: boolean;
}

export default function CommunityClient({ initialDecks, initialCount, initialFolders = [], currentUserId, showTournamentFilter }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialUsername = searchParams.get("username") || "";
  // Any filter in the URL means the server-provided page-1 data is wrong and a fetch is needed
  const hasInitialFilters = !!(
    initialUsername ||
    searchParams.get("q") ||
    searchParams.get("format") ||
    searchParams.get("sort") ||
    searchParams.get("page") ||
    searchParams.get("tags") ||
    searchParams.getAll("card").length > 0 ||
    searchParams.get("min_cards") ||
    searchParams.get("max_cards") ||
    searchParams.get("tournament")
  );

  const [decks, setDecks] = useState<PublicDeck[]>(hasInitialFilters ? [] : initialDecks);
  const [loading, setLoading] = useState(hasInitialFilters);
  const [totalCount, setTotalCount] = useState(hasInitialFilters ? 0 : initialCount);
  const [page, setPage] = useState(() => Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1));
  const [sort, setSort] = useState<"newest" | "most_viewed" | "name">(() => {
    const s = searchParams.get("sort");
    return s === "most_viewed" || s === "name" ? s : "newest";
  });
  const [format, setFormat] = useState<string>(() => {
    // Old bookmarked links (?format=Type+2) still work: run whatever was
    // stored in the URL through normalizeFormat to land on the canonical id.
    const raw = searchParams.get("format");
    return raw ? normalizeFormat(raw) : "";
  });
  const [search, setSearch] = useState(searchParams.get("q") || "");
  const [searchInput, setSearchInput] = useState(searchParams.get("q") || "");
  const [usernameFilter, setUsernameFilter] = useState(initialUsername);
  const [folders, setFolders] = useState<SharedFolder[]>(initialFolders);
  // The server sent the unfiltered list; a username filter narrows the strip
  // to that player's folders.
  const foldersFetchedFor = useRef("");
  useEffect(() => {
    if (usernameFilter === "" && foldersFetchedFor.current === "") return;
    foldersFetchedFor.current = usernameFilter;
    let cancelled = false;
    loadPublicFoldersAction({ username: usernameFilter || undefined }).then((r) => {
      if (!cancelled) setFolders(r.folders);
    });
    return () => { cancelled = true; };
  }, [usernameFilter]);
  const [tournamentOnly, setTournamentOnly] = useState(searchParams.get("tournament") === "1");
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(() => {
    const t = searchParams.get("tags");
    return t ? t.split(",").filter(Boolean) : [];
  });
  const [globalTags, setGlobalTags] = useState<DeckTag[]>([]);
  const [tagDropdownOpen, setTagDropdownOpen] = useState(false);
  const [tagFilterInput, setTagFilterInput] = useState("");
  const tagDropdownRef = useRef<HTMLDivElement>(null);
  const [cardFilters, setCardFilters] = useState<string[]>(() => searchParams.getAll("card"));
  const [cardDropdownOpen, setCardDropdownOpen] = useState(false);
  const [cardSearchInput, setCardSearchInput] = useState("");
  const [cardSuggestions, setCardSuggestions] = useState<string[]>([]);
  const cardDropdownRef = useRef<HTMLDivElement>(null);
  // Main-deck size: the committed range drives the query and URL; the popover
  // edits a draft that debounces into it (see effect below).
  const [cardCount, setCardCount] = useState<CardCountRange>(() => ({
    min: parseCardCount(searchParams.get("min_cards")),
    max: parseCardCount(searchParams.get("max_cards")),
  }));
  const [sizeDraft, setSizeDraft] = useState<CardCountDraft>(() => draftFromRange(cardCount));
  const [sizeDropdownOpen, setSizeDropdownOpen] = useState(false);
  const sizeDropdownRef = useRef<HTMLDivElement>(null);
  const isInitialMount = useRef(true);

  useEffect(() => {
    if (!tagDropdownOpen) return;
    function handleClick(e: MouseEvent) {
      if (tagDropdownRef.current && !tagDropdownRef.current.contains(e.target as Node)) {
        setTagDropdownOpen(false);
        setTagFilterInput("");
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [tagDropdownOpen]);

  useEffect(() => {
    if (!cardDropdownOpen) return;
    function handleClick(e: MouseEvent) {
      if (cardDropdownRef.current && !cardDropdownRef.current.contains(e.target as Node)) {
        setCardDropdownOpen(false);
        setCardSearchInput("");
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [cardDropdownOpen]);

  useEffect(() => {
    if (!sizeDropdownOpen) return;
    function handleClick(e: MouseEvent) {
      if (sizeDropdownRef.current && !sizeDropdownRef.current.contains(e.target as Node)) {
        setSizeDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [sizeDropdownOpen]);

  // Typed sizes commit after a pause so "57" doesn't fetch "5" first.
  useEffect(() => {
    const next = rangeFromDraft(sizeDraft.mode, sizeDraft.a, sizeDraft.b);
    if (next.min === cardCount.min && next.max === cardCount.max) return;
    const timer = setTimeout(() => {
      setCardCount(next);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [sizeDraft, cardCount]);

  // Debounced card-name autocomplete
  useEffect(() => {
    const term = cardSearchInput.trim();
    if (term.length < 2) {
      setCardSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      loadCardSuggestionsAction(term).then((res) => {
        if (res.success) setCardSuggestions(res.suggestions);
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [cardSearchInput]);

  // Load global tags for the filter row
  useEffect(() => {
    loadGlobalTagsAction().then((res) => {
      if (res.success) setGlobalTags(res.tags);
    });
  }, []);

  function toggleTagFilter(tagId: string) {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
    setPage(1);
  }

  function pickCardCount(n: number) {
    const already = cardCount.min === n && cardCount.max === n;
    setSizeDraft({ mode: "exact", a: already ? "" : String(n), b: "" });
    setCardCount(already ? EMPTY_RANGE : { min: n, max: n });
    setPage(1);
  }

  function clearCardCount() {
    setSizeDraft({ mode: "exact", a: "", b: "" });
    setCardCount(EMPTY_RANGE);
    setPage(1);
  }

  function toggleCardFilter(cardName: string) {
    setCardFilters((prev) =>
      prev.includes(cardName) ? prev.filter((n) => n !== cardName) : [...prev, cardName]
    );
    setPage(1);
  }

  const loadDecks = useCallback(async () => {
    setLoading(true);
    const params: LoadPublicDecksParams = {
      page,
      pageSize: PAGE_SIZE,
      sort,
      format: format || undefined,
      search: search || undefined,
      username: usernameFilter || undefined,
      tagIds: selectedTagIds.length > 0 ? selectedTagIds : undefined,
      cardNames: cardFilters.length > 0 ? cardFilters : undefined,
      tournamentOnly: tournamentOnly || undefined,
      minCards: cardCount.min ?? undefined,
      maxCards: cardCount.max ?? undefined,
    };
    const result = await loadPublicDecksAction(params);
    if (result.success) {
      setDecks(result.decks);
      setTotalCount(result.totalCount);
    }
    setLoading(false);
  }, [page, sort, format, search, usernameFilter, selectedTagIds, cardFilters, tournamentOnly, cardCount]);

  useEffect(() => {
    // Skip the initial fetch if we already have server-provided data (no URL filters)
    if (isInitialMount.current) {
      isInitialMount.current = false;
      if (!hasInitialFilters) return;
    }
    loadDecks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadDecks]);

  // Keep filter/sort/page state in the URL for deep links and refresh
  useEffect(() => {
    const qs = new URLSearchParams();
    if (search) qs.set("q", search);
    if (format) qs.set("format", format);
    if (sort !== "newest") qs.set("sort", sort);
    if (selectedTagIds.length > 0) qs.set("tags", selectedTagIds.join(","));
    for (const name of cardFilters) qs.append("card", name);
    if (cardCount.min != null) qs.set("min_cards", String(cardCount.min));
    if (cardCount.max != null) qs.set("max_cards", String(cardCount.max));
    if (tournamentOnly) qs.set("tournament", "1");
    if (usernameFilter) qs.set("username", usernameFilter);
    if (page > 1) qs.set("page", String(page));
    const next = qs.toString();
    if (next !== searchParams.toString()) {
      router.replace(next ? `/decklist/community?${next}` : "/decklist/community", { scroll: false });
    }
  }, [search, format, sort, selectedTagIds, cardFilters, cardCount, tournamentOnly, usernameFilter, page, router, searchParams]);

  // Reset to page 1 when filters change
  function handleSortChange(newSort: typeof sort) {
    setSort(newSort);
    setPage(1);
  }

  function handleFormatChange(newFormat: string) {
    setFormat(newFormat);
    setPage(1);
  }

  function handleSearch() {
    setSearch(searchInput);
    setPage(1);
  }

  function handleClearSearch() {
    setSearchInput("");
    setSearch("");
    setPage(1);
  }

  function handleClearUsername() {
    setUsernameFilter("");
    setPage(1);
  }

  function handleUsernameClick(username: string) {
    setUsernameFilter(username);
    goToPage(1);
  }

  function goToPage(n: number) {
    setPage(n);
    // Instant jump: smooth scrolling gets canceled by the re-render/URL replace that follows
    window.scrollTo({ top: 0 });
  }

  const totalPages = Math.ceil(totalCount / PAGE_SIZE);
  const sizeLabel = cardCountLabel(cardCount);

  return (
    <div className="w-full max-w-7xl mx-auto px-3 md:px-4 py-4 md:py-8 overflow-x-hidden">
      {/* Header */}
      <div className="mb-8">
        <h1 className="font-cinzel text-3xl font-bold tracking-tight mb-2">Community Decks</h1>
        <p className="text-muted-foreground">
          Browse public decks shared by the community.
        </p>
      </div>

      {/* Controls */}
      <div className="flex flex-col gap-3 mb-6">
        {/* Row 1: Search */}
        <div className="flex items-center gap-2 max-w-2xl">
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSearch()}
            placeholder="Search decks, players, or tournaments..."
            className="flex-1 min-w-0 px-3 py-2 border border-border rounded-lg bg-card text-sm focus:outline-none focus:border-primary/50 transition-colors"
          />
          <button
            onClick={handleSearch}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors flex-shrink-0"
          >
            Search
          </button>
          {search && (
            <button
              onClick={handleClearSearch}
              className="px-3 py-2 text-sm text-muted-foreground hover:text-foreground flex-shrink-0"
            >
              Clear
            </button>
          )}
        </div>

        {/* Row 2: Format / Sort / Tags */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Format filter */}
          <select
            value={format}
            onChange={(e) => handleFormatChange(e.target.value)}
            className="px-3 py-2 border border-border rounded-lg bg-card text-sm"
          >
            <option value="">All Formats</option>
            <option value="Limited">Limited</option>
            <option value="Unlimited">Unlimited</option>
            <option value="Teams">Teams</option>
            <option value="T2">T2</option>
            <option value="Paragon">Paragon</option>
          </select>

          {/* Sort */}
          <select
            value={sort}
            onChange={(e) => handleSortChange(e.target.value as typeof sort)}
            className="px-3 py-2 border border-border rounded-lg bg-card text-sm"
          >
            <option value="newest">Newest</option>
            <option value="most_viewed">Most Viewed</option>
            <option value="name">Name A-Z</option>
          </select>

          {/* Tournament-only toggle — hidden until any tournament has published decklists */}
          {showTournamentFilter && (
          <button
            onClick={() => { setTournamentOnly((v) => !v); setPage(1); }}
            className={`flex items-center gap-1.5 px-3 py-2 border rounded-lg text-sm transition-colors ${
              tournamentOnly
                ? "border-primary bg-primary/10 text-primary"
                : "border-border bg-card text-foreground hover:bg-muted"
            }`}
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 4h10v5a5 5 0 01-10 0V4zM7 6H5a2 2 0 00-2 2c0 1.105.895 2 2 2h2M17 6h2a2 2 0 012 2c0 1.105-.895 2-2 2h-2M12 14v4M8 21h8" />
            </svg>
            Tournament
          </button>
          )}

          {/* Tags dropdown */}
          {globalTags.length > 0 && (
            <div className="relative" ref={tagDropdownRef}>
              <button
                onClick={() => { setTagDropdownOpen((o) => !o); setTagFilterInput(""); }}
                className={`flex items-center gap-1.5 px-3 py-2 border rounded-lg text-sm transition-colors ${
                  selectedTagIds.length > 0
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-card text-foreground hover:bg-muted"
                }`}
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A2 2 0 013 12V7a2 2 0 012-2z" />
                </svg>
                Tags
                {selectedTagIds.length > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.5 rounded-full text-xs font-semibold bg-primary text-primary-foreground">
                    {selectedTagIds.length}
                  </span>
                )}
                <svg className={`w-3.5 h-3.5 transition-transform ${tagDropdownOpen ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {tagDropdownOpen && (
                <div className="absolute z-50 top-full mt-1.5 left-0 w-64 max-w-[calc(100vw-2rem)] bg-background border border-border rounded-xl shadow-xl">
                {/* Filter input */}
                <div className="px-3 pt-3 pb-2 border-b border-border">
                  <input
                    autoFocus
                    type="text"
                    placeholder="Filter tags…"
                    value={tagFilterInput}
                    onChange={(e) => setTagFilterInput(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-sm rounded-lg border border-border bg-card focus:outline-none focus:border-primary/50 transition-colors"
                  />
                </div>

                {/* Tag list */}
                <div className="max-h-64 overflow-y-auto">
                  {globalTags.filter((t) => t.name.toLowerCase().includes(tagFilterInput.toLowerCase())).length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-4">No matches</p>
                  ) : (
                    globalTags
                      .filter((t) => t.name.toLowerCase().includes(tagFilterInput.toLowerCase()))
                      .map((tag) => {
                        const active = selectedTagIds.includes(tag.id);
                        return (
                          <button
                            key={tag.id}
                            onClick={() => toggleTagFilter(tag.id)}
                            className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-muted transition-colors text-left"
                          >
                            <span className="w-4 flex-shrink-0 flex items-center justify-center">
                              {active && (
                                <svg className="w-3.5 h-3.5 text-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                                </svg>
                              )}
                            </span>
                            <span className="w-3 h-3 rounded-full flex-shrink-0 border border-black/10" style={{ backgroundColor: tag.color }} />
                            <span className="text-sm text-foreground">{tag.name}</span>
                          </button>
                        );
                      })
                  )}
                </div>

                {/* Footer: clear all */}
                {selectedTagIds.length > 0 && (
                  <div className="border-t border-border">
                    <button
                      onClick={() => { setSelectedTagIds([]); setPage(1); }}
                      className="w-full px-3 py-2 text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors text-left"
                    >
                      Clear all tags
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

          {/* Cards dropdown */}
          <div className="relative" ref={cardDropdownRef}>
            <button
              onClick={() => { setCardDropdownOpen((o) => !o); setCardSearchInput(""); }}
              className={`flex items-center gap-1.5 px-3 py-2 border rounded-lg text-sm transition-colors ${
                cardFilters.length > 0
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-card text-foreground hover:bg-muted"
              }`}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 4h9a2 2 0 012 2v12a2 2 0 01-2 2H8a2 2 0 01-2-2V6a2 2 0 012-2zM6 8H5a2 2 0 00-2 2v9a2 2 0 002 2h8" />
              </svg>
              Cards
              {cardFilters.length > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 rounded-full text-xs font-semibold bg-primary text-primary-foreground">
                  {cardFilters.length}
                </span>
              )}
              <svg className={`w-3.5 h-3.5 transition-transform ${cardDropdownOpen ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {cardDropdownOpen && (
              <div className="absolute z-50 top-full mt-1.5 left-0 w-72 max-w-[calc(100vw-2rem)] bg-background border border-border rounded-xl shadow-xl">
                {/* Search input */}
                <div className="px-3 pt-3 pb-2 border-b border-border">
                  <input
                    autoFocus
                    type="text"
                    placeholder="Search card names…"
                    value={cardSearchInput}
                    onChange={(e) => setCardSearchInput(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-sm rounded-lg border border-border bg-card focus:outline-none focus:border-primary/50 transition-colors"
                  />
                </div>

                {/* Suggestions */}
                <div className="max-h-64 overflow-y-auto">
                  {cardSearchInput.trim().length < 2 ? (
                    <p className="text-xs text-muted-foreground text-center py-4">Type at least 2 characters</p>
                  ) : cardSuggestions.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-4">No matches</p>
                  ) : (
                    cardSuggestions.map((name) => {
                      const active = cardFilters.includes(name);
                      return (
                        <button
                          key={name}
                          onClick={() => toggleCardFilter(name)}
                          className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-muted transition-colors text-left"
                        >
                          <span className="w-4 flex-shrink-0 flex items-center justify-center">
                            {active && (
                              <svg className="w-3.5 h-3.5 text-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                              </svg>
                            )}
                          </span>
                          <span className="text-sm text-foreground">{name}</span>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Footer: clear all */}
                {cardFilters.length > 0 && (
                  <div className="border-t border-border">
                    <button
                      onClick={() => { setCardFilters([]); setPage(1); }}
                      className="w-full px-3 py-2 text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors text-left"
                    >
                      Clear all cards
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Size (main-deck card count) dropdown */}
          <div className="relative" ref={sizeDropdownRef}>
            <button
              onClick={() => setSizeDropdownOpen((o) => !o)}
              className={`flex items-center gap-1.5 px-3 py-2 border rounded-lg text-sm transition-colors ${
                sizeLabel
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-card text-foreground hover:bg-muted"
              }`}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 9h16M4 15h16M10 3L8 21M16 3l-2 18" />
              </svg>
              {sizeLabel ?? "Size"}
              <svg className={`w-3.5 h-3.5 transition-transform ${sizeDropdownOpen ? "rotate-180" : ""}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {sizeDropdownOpen && (
              <div className="absolute z-50 top-full mt-1.5 left-0 w-80 max-w-[calc(100vw-2rem)] bg-background border border-border rounded-xl shadow-xl">
                {/* Mode + number(s) */}
                <div className="px-3 pt-3 pb-2 flex items-center gap-2">
                  <select
                    value={sizeDraft.mode}
                    onChange={(e) => setSizeDraft((d) => ({ ...d, mode: e.target.value as CardCountMode }))}
                    className="px-2 py-1.5 text-sm rounded-lg border border-border bg-card"
                  >
                    <option value="exact">Exactly</option>
                    <option value="min">At least</option>
                    <option value="max">At most</option>
                    <option value="between">Between</option>
                  </select>
                  <input
                    autoFocus
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="57"
                    aria-label={sizeDraft.mode === "between" ? "Minimum cards" : "Cards"}
                    value={sizeDraft.a}
                    onChange={(e) => setSizeDraft((d) => ({ ...d, a: e.target.value }))}
                    onKeyDown={(e) => e.key === "Enter" && setSizeDropdownOpen(false)}
                    className="w-16 px-2 py-1.5 text-sm rounded-lg border border-border bg-card focus:outline-none focus:border-primary/50 transition-colors"
                  />
                  {sizeDraft.mode === "between" ? (
                    <>
                      <span className="text-xs text-muted-foreground">–</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        placeholder="63"
                        aria-label="Maximum cards"
                        value={sizeDraft.b}
                        onChange={(e) => setSizeDraft((d) => ({ ...d, b: e.target.value }))}
                        onKeyDown={(e) => e.key === "Enter" && setSizeDropdownOpen(false)}
                        className="w-16 px-2 py-1.5 text-sm rounded-lg border border-border bg-card focus:outline-none focus:border-primary/50 transition-colors"
                      />
                    </>
                  ) : (
                    <span className="text-xs text-muted-foreground">cards</span>
                  )}
                </div>

                {/* Quick picks */}
                <div className="px-3 pb-3 flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs text-muted-foreground mr-0.5">Quick:</span>
                  {QUICK_CARD_COUNTS.map((n) => {
                    const active = cardCount.min === n && cardCount.max === n;
                    return (
                      <button
                        key={n}
                        onClick={() => pickCardCount(n)}
                        className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                          active
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border text-foreground hover:bg-muted"
                        }`}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>

                {/* Footer: clear */}
                {sizeLabel && (
                  <div className="border-t border-border">
                    <button
                      onClick={clearCardCount}
                      className="w-full px-3 py-2 text-xs text-muted-foreground hover:text-foreground hover:bg-muted transition-colors text-left"
                    >
                      Clear size
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>{/* end Row 2 */}
      </div>{/* end Controls */}

      {/* Active filter pills banner */}
      {(selectedTagIds.length > 0 || cardFilters.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <span className="text-xs text-muted-foreground">Filtered by:</span>
          {cardFilters.map((name) => (
            <button
              key={name}
              onClick={() => toggleCardFilter(name)}
              className="flex items-center gap-1 pl-2.5 pr-1.5 py-0.5 rounded-full text-xs font-medium border border-primary/30 bg-primary/10 text-primary"
            >
              {name}
              <svg className="w-3 h-3 opacity-70" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          ))}
          {selectedTagIds.map((id) => {
            const tag = globalTags.find((t) => t.id === id);
            if (!tag) return null;
            return (
              <button
                key={id}
                onClick={() => toggleTagFilter(id)}
                className="flex items-center gap-1 pl-2.5 pr-1.5 py-0.5 rounded-full text-xs font-medium"
                style={{ backgroundColor: tag.color, color: getContrastColor(tag.color) }}
              >
                {tag.name}
                <svg className="w-3 h-3 opacity-70" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            );
          })}
        </div>
      )}

      {/* Shared folders strip */}
      {folders.length > 0 && (
        <div className="mb-6">
          <h2 className="mb-2 text-sm font-semibold text-muted-foreground">Shared folders</h2>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {folders.map((f) => (
              <Link
                key={f.id}
                href={`/decklist/folders/${f.id}`}
                className="flex min-w-[11rem] max-w-[16rem] flex-shrink-0 items-center gap-2.5 rounded-lg border border-border bg-card px-3 py-2 hover:bg-muted transition-colors"
              >
                <svg className="w-5 h-5 flex-shrink-0 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
                </svg>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-foreground">{f.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {f.deck_count} {f.deck_count === 1 ? "deck" : "decks"}
                    {f.username && ` · ${f.username}`}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Username filter banner */}
      {usernameFilter && (
        <div className="flex items-center gap-2 mb-4 px-3 py-2 bg-primary/10 border border-primary/30 rounded-lg text-sm">
          <span className="text-primary">
            Showing decks by <strong>{usernameFilter}</strong>
          </span>
          <button
            onClick={handleClearUsername}
            className="ml-auto text-primary hover:text-primary/80 font-medium"
          >
            Show all decks
          </button>
        </div>
      )}

      {/* Results count */}
      {!(loading && decks.length === 0) && (
        <p className={`text-sm text-muted-foreground mb-4 transition-opacity ${loading ? "opacity-50" : ""}`}>
          {totalCount} {totalCount === 1 ? "deck" : "decks"} found
          {search && ` for "${search}"`}
          {format && ` in ${format}`}
          {selectedTagIds.length > 0 && ` · ${selectedTagIds.length} tag${selectedTagIds.length > 1 ? "s" : ""} selected`}
          {cardFilters.length > 0 && ` · ${cardFilters.length} card${cardFilters.length > 1 ? "s" : ""} selected`}
          {sizeLabel && ` · ${sizeLabel}`}
          {tournamentOnly && " · tournament decks"}
        </p>
      )}

      {/* Loading (first load only — otherwise the stale grid stays visible, dimmed) */}
      {loading && decks.length === 0 ? (
        <div className="flex items-center justify-center min-h-[300px]">
          <div className="text-center">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-foreground mx-auto"></div>
            <p className="mt-4 text-muted-foreground">Loading decks...</p>
          </div>
        </div>
      ) : decks.length === 0 ? (
        <div className="text-center py-16">
          <svg className="mx-auto h-16 w-16 text-muted-foreground mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
          </svg>
          <h3 className="text-lg font-medium mb-2">No public decks found</h3>
          <p className="text-muted-foreground">
            {search || format || selectedTagIds.length > 0 || cardFilters.length > 0 || tournamentOnly || usernameFilter
              ? "Try adjusting your search or filters."
              : "Be the first to share a deck! Go to My Decks and make one public."}
          </p>
        </div>
      ) : (
        <>
          {/* Deck grid */}
          <div className="relative">
            <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 transition-opacity ${loading ? "opacity-50 pointer-events-none" : ""}`}>
              {decks.map((deck) => (
                <DeckCard key={deck.id} deck={deck} currentUserId={currentUserId} onUsernameClick={handleUsernameClick} />
              ))}
            </div>
            {loading && (
              <div className="absolute inset-0 flex items-start justify-center pt-24">
                <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-foreground"></div>
              </div>
            )}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-center gap-2 mt-8">
              <button
                onClick={() => goToPage(Math.max(1, page - 1))}
                disabled={page === 1 || loading}
                className="px-3 py-2 border border-border rounded-lg text-sm disabled:opacity-40 hover:bg-muted transition-colors"
              >
                Previous
              </button>
              {getPageNumbers(page, totalPages).map((p, i) =>
                p === "…" ? (
                  <span key={`ellipsis-${i}`} className="px-1 text-sm text-muted-foreground">…</span>
                ) : (
                  <button
                    key={p}
                    onClick={() => goToPage(p)}
                    disabled={loading}
                    className={`min-w-[2.5rem] px-3 py-2 rounded-lg text-sm transition-colors disabled:opacity-40 ${
                      p === page
                        ? "bg-primary text-primary-foreground"
                        : "border border-border hover:bg-muted"
                    }`}
                  >
                    {p}
                  </button>
                )
              )}
              <button
                onClick={() => goToPage(Math.min(totalPages, page + 1))}
                disabled={page === totalPages || loading}
                className="px-3 py-2 border border-border rounded-lg text-sm disabled:opacity-40 hover:bg-muted transition-colors"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function getPreviewImages(deck: PublicDeck): [string | null, string | null] {
  return [getCardImageUrl(deck.preview_card_1), getCardImageUrl(deck.preview_card_2)];
}

export function DeckCard({ deck, currentUserId, onUsernameClick }: { deck: PublicDeck; currentUserId?: string; onUsernameClick: (username: string) => void }) {
  const router = useRouter();
  const [img1, img2] = getPreviewImages(deck);
  const hasPreview = img1 || img2;
  const isOwner = !!currentUserId && deck.user_id === currentUserId;
  const [copying, setCopying] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [generateDeck, setGenerateDeck] = useState<Deck | null>(null);
  const [generateMode, setGenerateMode] = useState<"pdf" | "image" | null>(null);
  const [loadingGenerate, setLoadingGenerate] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);

  async function handleDownload(e: React.MouseEvent) {
    e.preventDefault();
    setDownloading(true);
    const result = await loadPublicDeckAction(deck.id);
    setDownloading(false);
    if (!result.success || !result.deck) return;
    const cards = (result.deck as any).cards as { card_name: string; quantity: number; zone: 'main' | 'reserve' | 'maybeboard' }[];
    const main = cards.filter((c) => c.zone === 'main').sort((a, b) => a.card_name.localeCompare(b.card_name));
    const reserve = cards.filter((c) => c.zone === 'reserve').sort((a, b) => a.card_name.localeCompare(b.card_name));
    const lines: string[] = [];
    main.forEach((c) => lines.push(`${c.quantity}\t${c.card_name}`));
    if (reserve.length > 0) {
      lines.push("");
      lines.push("Reserve:");
      reserve.forEach((c) => lines.push(`${c.quantity}\t${c.card_name}`));
    }
    const blob = new Blob([lines.join("\n")], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${deck.name.replace(/\s+/g, "_")}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  async function handleCopyAndEdit(e: React.MouseEvent) {
    e.preventDefault();
    setCopying(true);
    const result = await copyPublicDeckAction(deck.id);
    if (result.success && (result as any).deckId) {
      router.push(`/decklist/card-search?deckId=${(result as any).deckId}`);
    } else {
      // Not logged in or error — send to sign-in
      router.push("/sign-in");
    }
    setCopying(false);
  }

  async function handleGenerate(mode: "pdf" | "image") {
    setLoadingGenerate(true);
    const result = await loadPublicDeckAction(deck.id);
    setLoadingGenerate(false);
    if (!result.success || !result.deck) return;
    const cloudDeck = result.deck as any;
    const deckForModal: Deck = {
      id: cloudDeck.id,
      name: cloudDeck.name || deck.name,
      description: cloudDeck.description || "",
      format: cloudDeck.format || deck.format,
      cards: (cloudDeck.cards || []).map((c: any) => ({
        card: {
          name: c.card_name,
          set: c.card_set || "",
          imgFile: c.card_img_file || "",
          dataLine: "", officialSet: "", type: "", brigade: "",
          strength: "", toughness: "", class: "", identifier: "",
          specialAbility: "", rarity: "", reference: "", alignment: "",
          legality: "", testament: "", isGospel: false,
        } as Card,
        quantity: c.quantity,
        zone: c.zone,
      })),
      createdAt: new Date(cloudDeck.created_at || deck.created_at),
      updatedAt: new Date(cloudDeck.updated_at || deck.updated_at),
    };
    setGenerateDeck(deckForModal);
    setGenerateMode(mode);
  }

  return (
    <div className="flex flex-col bg-card rounded-lg border border-border/60 overflow-hidden custom-gradient-bg">
      {/* Clickable preview area */}
      <Link href={`/decklist/${deck.id}`} className="flex-1 block group">
        {/* Card preview */}
        {formatDeckType(deck.format) === "Paragon" && deck.paragon ? (
          <div className="h-36 overflow-hidden">
            <Image src={paragonImageUrl(deck.paragon)} alt={deck.paragon} width={400} height={560} className="w-full h-full object-cover object-top group-hover:brightness-90 transition-[filter]" />
          </div>
        ) : hasPreview ? (
          <div className="relative h-36 overflow-hidden">
            <div className="relative h-full flex items-center justify-center gap-1 px-2 py-2">
              {/* 128px tall inside the py-2 box, 89px wide at the 345x495 card aspect — sized
                  to the rendered box so the optimizer serves the 96/256 variants, not the scan. */}
              {img1 && <Image src={img1} alt="" width={89} height={128} className="h-full object-contain rounded-sm group-hover:brightness-90 transition-[filter]" />}
              {img2 && <Image src={img2} alt="" width={89} height={128} className="h-full object-contain rounded-sm group-hover:brightness-90 transition-[filter]" />}
            </div>
          </div>
        ) : (
          <div className="h-36 bg-muted flex items-center justify-center group-hover:bg-muted/80 transition-colors">
            <svg className="w-12 h-12 text-muted-foreground/50" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
            </svg>
          </div>
        )}

        <div className="p-4">
          <h3 className="font-semibold text-lg truncate mb-1">{deck.name}</h3>

          {/* Tournament placement badge */}
          {deck.tournament && deck.tournament.placement != null && (
            <div className={`flex items-center gap-1.5 mb-2 px-2.5 py-1.5 rounded text-xs border ${
              deck.tournament.placement === 1
                ? "bg-yellow-50 dark:bg-yellow-900/20 border-yellow-300 dark:border-yellow-700/60"
                : deck.tournament.placement === 2
                ? "bg-muted/40 border-border"
                : deck.tournament.placement === 3
                ? "bg-orange-50 dark:bg-orange-900/15 border-orange-300 dark:border-orange-800/50"
                : "bg-muted border-border"
            }`}>
              {deck.tournament.placement <= 3 && (
                <TrophyIcon place={deck.tournament.placement} className="w-4 h-4 flex-shrink-0" />
              )}
              <span className={`font-semibold ${
                deck.tournament.placement === 1
                  ? "text-yellow-700 dark:text-yellow-300"
                  : deck.tournament.placement === 2
                  ? "text-foreground"
                  : deck.tournament.placement === 3
                  ? "text-orange-700 dark:text-orange-300"
                  : "text-muted-foreground"
              }`}>
                {getPlacementLabel(deck.tournament.placement)}
              </span>
              <span className="text-muted-foreground truncate" title={deck.tournament.tournament_name}>
                {shortTournamentName(deck.tournament.tournament_name)}
                {deck.tournament.participant_count > 0 && (
                  <> ({deck.tournament.participant_count} players)</>
                )}
              </span>
            </div>
          )}

          <div className="flex items-center justify-between mb-2">
            {deck.username && (
              <p className="text-sm text-muted-foreground">
                by{" "}
                <span
                  role="link"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onUsernameClick(deck.username!);
                  }}
                  className="text-muted-foreground underline hover:text-foreground cursor-pointer"
                >
                  {deck.username}
                </span>
              </p>
            )}
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              {(deck.view_count ?? 0) > 0 && <span>{deck.view_count} views</span>}
              <span>{timeAgo(deck.updated_at)}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 text-sm mb-3">
            <span className={FORMAT_CHIP}>{formatDeckType(deck.format)}</span>
            <span className="text-muted-foreground">{deck.card_count || 0} cards</span>
            {deck.is_legal === false && (
              <span className="text-[10px] font-medium text-red-600 dark:text-red-400">Not Legal</span>
            )}
            {deck.total_price != null && deck.total_price > 0 && (
              <span className="text-green-600 dark:text-green-400">${deck.total_price.toFixed(2)}</span>
            )}
            {deck.budget_price != null && deck.total_price != null && deck.budget_price < deck.total_price - 0.005 && (
              <span className="text-[10px] text-muted-foreground" title={`Minimum price using cheapest available printings: $${deck.budget_price.toFixed(2)}`}>
                min ${deck.budget_price.toFixed(2)}
              </span>
            )}
          </div>

          {deck.tags && deck.tags.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {deck.tags.slice(0, 6).map((tag) => (
                <span
                  key={tag.id}
                  className="px-2 py-0.5 rounded-full text-xs font-medium"
                  style={{ backgroundColor: tag.color, color: getContrastColor(tag.color) }}
                >
                  {tag.name}
                </span>
              ))}
            </div>
          )}
        </div>
      </Link>

      {/* Action buttons */}
      <div className="flex gap-2 px-4 pb-4">
        <Link
          href={`/decklist/${deck.id}`}
          className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-sm border border-border rounded-lg hover:bg-primary/10 hover:text-primary hover:border-primary/30 transition-colors font-medium"
        >
          <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
          </svg>
          View
        </Link>

        {currentUserId && (isOwner ? (
          <Link
            href={`/decklist/card-search?deckId=${deck.id}`}
            prefetch={false}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-sm border border-border rounded-lg hover:bg-primary/10 hover:text-primary hover:border-primary/30 transition-colors font-medium"
          >
            <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
            Edit
          </Link>
        ) : (
          <button
            onClick={handleCopyAndEdit}
            disabled={copying}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-sm border border-border rounded-lg hover:bg-muted transition-colors font-medium disabled:opacity-60 whitespace-nowrap"
          >
            {copying ? (
              <div className="w-4 h-4 border-2 border-muted-foreground border-t-transparent rounded-full animate-spin" />
            ) : (
              <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
              </svg>
            )}
            {copying ? "Copying…" : "Copy"}
          </button>
        ))}

        <GoldfishButton deckId={deck.id} deckName={deck.name} format={deck.format} iconOnly />

        {/* Export dropdown — PDF, Image, Download */}
        <div className="relative flex-shrink-0">
          <button
            onClick={() => setShowExportMenu(!showExportMenu)}
            title="Export"
            className="flex items-center justify-center px-2.5 h-full border border-border rounded-lg hover:bg-muted transition-colors"
          >
            {loadingGenerate || downloading ? (
              <div className="w-4 h-4 border-2 border-muted-foreground border-t-transparent rounded-full animate-spin" />
            ) : (
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
              </svg>
            )}
          </button>
          {showExportMenu && (
            <div className="absolute right-0 bottom-full mb-1 bg-card border border-border rounded-lg shadow-lg py-1 z-50 min-w-[140px]">
              <button
                onClick={() => { handleGenerate("pdf"); setShowExportMenu(false); }}
                disabled={loadingGenerate}
                className="w-full text-left px-3 py-1.5 text-sm hover:bg-muted flex items-center gap-2"
              >
                <svg className="w-3.5 h-3.5 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                </svg>
                Generate PDF
              </button>
              <button
                onClick={() => { handleGenerate("image"); setShowExportMenu(false); }}
                disabled={loadingGenerate}
                className="w-full text-left px-3 py-1.5 text-sm hover:bg-muted flex items-center gap-2"
              >
                <svg className="w-3.5 h-3.5 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                Generate Image
              </button>
              <button
                onClick={() => { handleDownload(new MouseEvent("click") as any); setShowExportMenu(false); }}
                disabled={downloading}
                className="w-full text-left px-3 py-1.5 text-sm hover:bg-muted flex items-center gap-2"
              >
                <svg className="w-3.5 h-3.5 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Download .txt
              </button>
            </div>
          )}
        </div>
      </div>

      {generateDeck && generateMode === "pdf" && (
        <GeneratePDFModal
          deck={generateDeck}
          onClose={() => { setGenerateDeck(null); setGenerateMode(null); }}
          isLegal={deck.is_legal ?? null}
        />
      )}
      {generateDeck && generateMode === "image" && (
        <GenerateDeckImageModal
          deck={generateDeck}
          onClose={() => { setGenerateDeck(null); setGenerateMode(null); }}
          isLegal={deck.is_legal ?? null}
        />
      )}
    </div>
  );
}
