"use server";

import { createClient } from "../../utils/supabase/server";
import { revalidatePath, revalidateTag } from "next/cache";
import { checkDeck } from "@/utils/deckcheck";
import type { DeckCheckCard, DeckCheckResult } from "@/utils/deckcheck/types";
import type { DeckZone } from "./card-search/types/deck";
import { deckFormatFilterFor, deckFamilyFilterFor } from "@/lib/api/cache";
import { findCard } from "@/lib/cards/lookup";
import { FORMAT_IDS, type FormatId } from "@/lib/formats";
import { getSupabaseAdmin } from "@/lib/pricing/supabase-admin";
import { isKnownCardKey } from "@/lib/scan/cardKeys";
import { scanDeckFormat } from "@/lib/scan/deckClassify";
import { cleanOutcomes, validateHandoff } from "./scan/lib/validateHandoff";
import { forceMainOnly } from "./scan/lib/forceMainOnly";
import type { DeckOutcome, SaveRow } from "./scan/lib/handoff";
import { loadDeckTournamentContext, type DeckTournamentContext } from "./deckTournamentContext";
import { mergeDeckCardRows } from "./mergeDeckCards";
import { defaultCovers } from "./defaultCovers";
import { MAX_PINNED_DECKS, PIN_LIMIT_MESSAGE } from "./my-decks/pinning";
import { summarizeDeckCards, type DeckCardSummary } from "./my-decks/deckSearch";

// Three-state deck visibility. Mirrors the `visibility` column on `decks`.
//   private  -> owner only
//   unlisted -> anyone with the link can view; hidden from community/sitemap
//   public   -> viewable by link AND listed in community search
export type DeckVisibility = "private" | "unlisted" | "public";

// Types matching the database schema
export interface DeckData {
  id?: string;
  user_id?: string;
  name: string;
  description?: string;
  format?: string;
  paragon?: string;
  folder_id?: string | null;
  is_public?: boolean;
  visibility?: DeckVisibility;
  card_count?: number;
  preview_card_1?: string | null;
  preview_card_2?: string | null;
  /** Shown at the top of the owner's My Decks; at most MAX_PINNED_DECKS. */
  is_pinned?: boolean;
  created_at?: string;
  updated_at?: string;
  tags?: GlobalTag[];
  total_price?: number | null;
  budget_price?: number | null;
  /** Card names in the deck, for My Decks search; only loaded on request. */
  cards?: DeckCardSummary[];
}

export interface DeckCardData {
  id?: string;
  deck_id?: string;
  card_name: string;
  card_set?: string;
  card_img_file?: string;
  quantity: number;
  zone: DeckZone;
}

export interface SaveDeckParams {
  deckId?: string; // If provided, update existing deck; if not, create new
  name: string;
  description?: string;
  format?: string;
  paragon?: string;
  folderId?: string | null;
  cards: DeckCardData[];
  previewCard1?: string | null; // card_img_file for preview
  previewCard2?: string | null;
}

/**
 * Whether `folderId` is one of `userId`'s own folders.
 *
 * decks.folder_id is written by the deck's owner and nothing checks the
 * folder's owner: the FK only requires the folder to exist, and the decks RLS
 * policies look at the deck's user_id alone. Since folders became shareable
 * (migration 121) their ids are public, so a deck could be filed into someone
 * else's shared folder and render under their name with no way for them to
 * remove it. The write paths refuse that here; the shared-folder reads also
 * filter on the folder owner's user_id in case a row gets in another way.
 */
async function ownsFolder(
  supabase: Awaited<ReturnType<typeof createClient>>,
  folderId: string,
  userId: string,
): Promise<boolean> {
  const { data } = await supabase
    .from("deck_folders")
    .select("id")
    .eq("id", folderId)
    .eq("user_id", userId)
    .maybeSingle();
  return !!data;
}

/**
 * Save a deck (create new or update existing)
 */
export async function saveDeckAction(params: SaveDeckParams) {
  try {
    const supabase = await createClient();

    // Check authentication
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error: "You must be logged in to save a deck",
      };
    }

    const { deckId, name, description, format, paragon, folderId, cards } = params;
    // A cover whose card left the main deck and Reserve is swapped for the builder's pick, and so is a missing one
    // (Duplicate, a deck read from a photo).
    const [previewCard1, previewCard2] = defaultCovers(cards, [params.previewCard1, params.previewCard2]);

    if (folderId && !(await ownsFolder(supabase, folderId, user.id))) {
      return { success: false, error: "Folder not found" };
    }

    // Calculate card count (main deck only — reserve and maybeboard excluded).
    // A card with no zone is saved as main (mergeDeckCardRows), so it counts as main.
    const cardCount = cards
      .filter(card => (card.zone ?? 'main') === 'main')
      .reduce((sum, card) => sum + card.quantity, 0);

    if (deckId) {
      // Update existing deck
      const { data: deck, error: deckError } = await supabase
        .from("decks")
        .update({
          name,
          description: description || null,
          format: format || null,
          paragon: paragon || null,
          folder_id: folderId || null,
          card_count: cardCount,
          preview_card_1: previewCard1 ?? null,
          preview_card_2: previewCard2 ?? null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", deckId)
        .eq("user_id", user.id) // Ensure user owns the deck
        .select()
        .single();

      if (deckError) {
        console.error("Error updating deck:", deckError);
        return {
          success: false,
          error: "Failed to update deck",
        };
      }

      // Atomically replace deck cards — if insert fails, delete rolls back too
      const cardsForRpc = mergeDeckCardRows(cards);

      const { error: replaceError } = await supabase.rpc("replace_deck_cards", {
        p_deck_id: deckId,
        p_cards: cardsForRpc,
      });

      if (replaceError) {
        console.error("Error replacing deck cards:", replaceError);
        return {
          success: false,
          error: "Failed to save deck cards",
        };
      }

      // Run comprehensive deck legality check (maybeboard excluded — scratchpad)
      let deckCheckResult: DeckCheckResult | null = null;
      try {
        const mainCards: DeckCheckCard[] = cards
          .filter(c => c.zone === 'main')
          .map(c => ({ name: c.card_name, set: c.card_set || "", quantity: c.quantity }));
        const reserveCards: DeckCheckCard[] = cards
          .filter(c => c.zone === 'reserve')
          .map(c => ({ name: c.card_name, set: c.card_set || "", quantity: c.quantity }));

        deckCheckResult = await checkDeck(mainCards, reserveCards, params.format, params.paragon ?? null);

        await supabase
          .from("decks")
          .update({
            is_legal: deckCheckResult.valid,
            deckcheck_issues: deckCheckResult.issues,
          })
          .eq("id", deckId);
      } catch (e) {
        // Deckcheck failure should not block save
        console.error("Deckcheck failed:", e);
      }

      revalidatePath("/decklist/my-decks");
      revalidatePath(`/decklist/card-search`);
      revalidateTag("public-decks-list");
      revalidateTag(`public-deck:${deckId}`);

      return {
        success: true,
        deckId: deck.id,
        message: "Deck updated successfully",
        deckCheckResult,
      };
    } else {
      // Create new deck
      const { data: deck, error: deckError } = await supabase
        .from("decks")
        .insert({
          user_id: user.id,
          name,
          description: description || null,
          format: format || null,
          paragon: paragon || null,
          folder_id: folderId || null,
          card_count: cardCount,
          preview_card_1: previewCard1 ?? null,
          preview_card_2: previewCard2 ?? null,
        })
        .select()
        .single();

      if (deckError) {
        console.error("Error creating deck:", deckError);
        return {
          success: false,
          error: "Failed to create deck",
        };
      }

      // Insert cards in batches to avoid payload size limits
      if (cards.length > 0) {
        const cardsToInsert = mergeDeckCardRows(cards).map((card) => ({
          deck_id: deck.id,
          ...card,
        }));

        const BATCH_SIZE = 500;
        for (let i = 0; i < cardsToInsert.length; i += BATCH_SIZE) {
          const batch = cardsToInsert.slice(i, i + BATCH_SIZE);
          const { error: insertError } = await supabase
            .from("deck_cards")
            .insert(batch);

          if (insertError) {
            console.error(`Error inserting deck cards batch ${Math.floor(i / BATCH_SIZE) + 1}:`, insertError);
            // Rollback: delete the deck we just created
            await supabase.from("decks").delete().eq("id", deck.id);
            return {
              success: false,
              error: "Failed to save deck cards",
            };
          }
        }
      }

      // Run comprehensive deck legality check (maybeboard excluded — scratchpad)
      let deckCheckResult: DeckCheckResult | null = null;
      try {
        const mainCards: DeckCheckCard[] = cards
          .filter(c => c.zone === 'main')
          .map(c => ({ name: c.card_name, set: c.card_set || "", quantity: c.quantity }));
        const reserveCards: DeckCheckCard[] = cards
          .filter(c => c.zone === 'reserve')
          .map(c => ({ name: c.card_name, set: c.card_set || "", quantity: c.quantity }));

        deckCheckResult = await checkDeck(mainCards, reserveCards, params.format, params.paragon ?? null);

        await supabase
          .from("decks")
          .update({
            is_legal: deckCheckResult.valid,
            deckcheck_issues: deckCheckResult.issues,
          })
          .eq("id", deck.id);
      } catch (e) {
        // Deckcheck failure should not block save
        console.error("Deckcheck failed:", e);
      }

      revalidatePath("/decklist/my-decks");

      return {
        success: true,
        deckId: deck.id,
        message: "Deck created successfully",
        deckCheckResult,
      };
    }
  } catch (error) {
    console.error("Error in saveDeckAction:", error);
    return {
      success: false,
      error: "An unexpected error occurred",
    };
  }
}

/**
 * Load all decks for the current user
 */
export async function loadUserDecksAction({ withCards = false } = {}) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error: "You must be logged in to view your decks",
        decks: [],
      };
    }

    const { data: decks, error } = await supabase
      .from("decks")
      .select(`
        *,
        deck_cards (
          quantity,
          zone${withCards ? ",\n          card_name" : ""}
        )
      `)
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false });

    if (error) {
      console.error("Error loading decks:", error);
      return {
        success: false,
        error: "Failed to load decks",
        decks: [],
      };
    }

    // Calculate main deck count for each deck from the actual cards
    const deckIds = (decks || []).map((d: any) => d.id).filter(Boolean);
    let tagsMap = new Map<string, GlobalTag[]>();
    if (deckIds.length > 0) {
      const { data: tagRows } = await supabase
        .from("deck_tags")
        .select("deck_id, global_tags(id, name, color)")
        .in("deck_id", deckIds);
      for (const row of tagRows || []) {
        if (!row.global_tags) continue;
        const existing = tagsMap.get(row.deck_id) || [];
        existing.push(row.global_tags as unknown as GlobalTag);
        tagsMap.set(row.deck_id, existing);
      }
    }

    // Batch-fetch total prices and budget prices for all returned decks
    let priceMap = new Map<string, number>();
    let budgetPriceMap = new Map<string, number>();
    if (deckIds.length > 0) {
      const [priceResult, budgetResult] = await Promise.all([
        supabase.rpc("get_deck_total_prices", { deck_ids: deckIds }),
        supabase.rpc("get_deck_budget_prices", { deck_ids: deckIds }),
      ]);

      if (priceResult.error) {
        console.error("Error fetching deck prices:", priceResult.error);
      }
      for (const row of (priceResult.data || []) as any[]) {
        if (row.total_price > 0) {
          priceMap.set(row.deck_id, parseFloat(row.total_price));
        }
      }

      if (budgetResult.error) {
        console.error("Error fetching budget prices:", budgetResult.error);
      }
      for (const row of (budgetResult.data || []) as any[]) {
        if (row.budget_price > 0) {
          budgetPriceMap.set(row.deck_id, parseFloat(row.budget_price));
        }
      }
    }

    const decksWithCounts = (decks || []).map((deck: any) => {
      const mainDeckCount = (deck.deck_cards || [])
        .filter((card: any) => card.zone === 'main')
        .reduce((sum: number, card: any) => sum + card.quantity, 0);

      return {
        ...deck,
        card_count: mainDeckCount,
        deck_cards: undefined,
        cards: withCards ? summarizeDeckCards(deck.deck_cards || []) : undefined,
        tags: tagsMap.get(deck.id) || [],
        total_price: priceMap.get(deck.id) || null,
        budget_price: budgetPriceMap.get(deck.id) || null,
      };
    });

    return {
      success: true,
      decks: decksWithCounts,
    };
  } catch (error) {
    console.error("Error in loadUserDecksAction:", error);
    return {
      success: false,
      error: "An unexpected error occurred",
      decks: [],
    };
  }
}

/** One row of a "pick one of my decks" list: what `MyDeckList` draws. */
export interface MyDeckListEntry {
  id: string;
  name: string;
  format?: string;
  paragon?: string;
  card_count?: number;
  updated_at?: string;
  preview_card_1?: string | null;
  preview_card_2?: string | null;
}

/**
 * The current user's decks for a picker: one query over `decks`, and the card
 * count is the stored one. `loadUserDecksAction` also fetches every card row,
 * the tags and two price totals, which My Decks shows and a picker does not.
 */
export async function loadMyDeckListAction(): Promise<{
  success: boolean;
  decks: MyDeckListEntry[];
  error?: string;
}> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error: "You must be logged in to view your decks",
        decks: [],
      };
    }

    const { data: decks, error } = await supabase
      .from("decks")
      .select("id, name, format, paragon, card_count, updated_at, preview_card_1, preview_card_2")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false });

    if (error) {
      console.error("Error loading deck list:", error);
      return { success: false, error: "Failed to load decks", decks: [] };
    }

    return { success: true, decks: (decks || []) as MyDeckListEntry[] };
  } catch (error) {
    console.error("Error in loadMyDeckListAction:", error);
    return { success: false, error: "An unexpected error occurred", decks: [] };
  }
}

/**
 * Load a specific deck by ID with all its cards
 */
export async function loadDeckByIdAction(deckId: string) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error: "You must be logged in to view this deck",
        deck: null,
      };
    }

    // Load deck
    const { data: deck, error: deckError } = await supabase
      .from("decks")
      .select("*")
      .eq("id", deckId)
      .single();

    if (deckError) {
      console.error("Error loading deck:", deckError);
      return {
        success: false,
        error: "Deck not found",
        deck: null,
      };
    }

    // Check permissions (user owns deck or deck is public)
    if (deck.user_id !== user.id && !deck.is_public) {
      return {
        success: false,
        error: "You don't have permission to view this deck",
        deck: null,
      };
    }

    // Load deck cards — paginate past Supabase's default 1000-row limit
    let cards: any[] = [];
    {
      const PAGE_SIZE = 1000;
      let offset = 0;
      let hasMore = true;
      while (hasMore) {
        const { data: batch, error: batchError } = await supabase
          .from("deck_cards")
          .select("*")
          .eq("deck_id", deckId)
          .order("card_name")
          .range(offset, offset + PAGE_SIZE - 1);

        if (batchError) {
          console.error("Error loading deck cards:", batchError);
          return {
            success: false,
            error: "Failed to load deck cards",
            deck: null,
          };
        }

        cards = cards.concat(batch || []);
        hasMore = (batch?.length || 0) === PAGE_SIZE;
        offset += PAGE_SIZE;
      }
    }

    return {
      success: true,
      deck: {
        ...deck,
        cards: cards || [],
      },
      isOwner: deck.user_id === user.id,
    };
  } catch (error) {
    console.error("Error in loadDeckByIdAction:", error);
    return {
      success: false,
      error: "An unexpected error occurred",
      deck: null,
    };
  }
}

/**
 * Delete a deck
 */
export async function deleteDeckAction(deckId: string) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error: "You must be logged in to delete a deck",
      };
    }

    // Delete deck (cards will be cascade deleted)
    const { error } = await supabase
      .from("decks")
      .delete()
      .eq("id", deckId)
      .eq("user_id", user.id); // Ensure user owns the deck

    if (error) {
      console.error("Error deleting deck:", error);
      return {
        success: false,
        error: "Failed to delete deck",
      };
    }

    revalidatePath("/decklist/my-decks");
    revalidateTag("public-decks-list");
    revalidateTag(`public-deck:${deckId}`);

    return {
      success: true,
      message: "Deck deleted successfully",
    };
  } catch (error) {
    console.error("Error in deleteDeckAction:", error);
    return {
      success: false,
      error: "An unexpected error occurred",
    };
  }
}

/**
 * Duplicate a deck
 */
export async function duplicateDeckAction(deckId: string, newName?: string) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error: "You must be logged in to duplicate a deck",
      };
    }

    // Load the original deck
    const loadResult = await loadDeckByIdAction(deckId);
    if (!loadResult.success || !loadResult.deck) {
      return {
        success: false,
        error: loadResult.error || "Failed to load deck",
      };
    }

    const originalDeck = loadResult.deck;

    // Create new deck with copied data
    const saveResult = await saveDeckAction({
      name: newName || `${originalDeck.name} (Copy)`,
      format: originalDeck.format,
      paragon: originalDeck.paragon,
      previewCard1: originalDeck.preview_card_1 ?? null,
      previewCard2: originalDeck.preview_card_2 ?? null,
      // A public deck in someone else's folder: the copy is yours, the folder isn't.
      folderId: originalDeck.user_id === user.id ? originalDeck.folder_id : null,
      cards: originalDeck.cards,
    });

    if (!saveResult.success) {
      return {
        success: false,
        error: saveResult.error || "Failed to duplicate deck",
      };
    }

    revalidatePath("/decklist/my-decks");

    return {
      success: true,
      deckId: saveResult.deckId,
      message: "Deck duplicated successfully",
    };
  } catch (error) {
    console.error("Error in duplicateDeckAction:", error);
    return {
      success: false,
      error: "An unexpected error occurred",
    };
  }
}

/**
 * Folder Management Actions
 */

export interface FolderData {
  id?: string;
  user_id?: string;
  parent_folder_id?: string | null;
  name: string;
  /** Same three states as decks; sharing a folder is view-only. */
  visibility?: DeckVisibility;
  created_at?: string;
}

/**
 * Load all folders for the current user
 */
export async function loadUserFoldersAction() {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error: "You must be logged in to view folders",
        folders: [],
      };
    }

    const { data: folders, error } = await supabase
      .from("deck_folders")
      .select("*")
      .eq("user_id", user.id)
      .order("name");

    if (error) {
      console.error("Error loading folders:", error);
      return {
        success: false,
        error: "Failed to load folders",
        folders: [],
      };
    }

    return {
      success: true,
      folders: folders || [],
    };
  } catch (error) {
    console.error("Error in loadUserFoldersAction:", error);
    return {
      success: false,
      error: "An unexpected error occurred",
      folders: [],
    };
  }
}

/**
 * Create a new folder
 */
export async function createFolderAction(name: string, parentFolderId?: string | null) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error: "You must be logged in to create a folder",
      };
    }

    if (!name || name.trim().length === 0) {
      return {
        success: false,
        error: "Folder name cannot be empty",
      };
    }

    if (name.length > 100) {
      return {
        success: false,
        error: "Folder name must be 100 characters or less",
      };
    }

    const { data: folder, error } = await supabase
      .from("deck_folders")
      .insert({
        user_id: user.id,
        name: name.trim(),
        parent_folder_id: parentFolderId || null,
      })
      .select()
      .single();

    if (error) {
      console.error("Error creating folder:", error);
      return {
        success: false,
        error: "Failed to create folder",
      };
    }

    revalidatePath("/decklist/my-decks");

    return {
      success: true,
      folder,
      message: "Folder created successfully",
    };
  } catch (error) {
    console.error("Error in createFolderAction:", error);
    return {
      success: false,
      error: "An unexpected error occurred",
    };
  }
}

/**
 * Rename a folder
 */
export async function renameFolderAction(folderId: string, newName: string) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error: "You must be logged in to rename a folder",
      };
    }

    if (!newName || newName.trim().length === 0) {
      return {
        success: false,
        error: "Folder name cannot be empty",
      };
    }

    if (newName.length > 100) {
      return {
        success: false,
        error: "Folder name must be 100 characters or less",
      };
    }

    const { error } = await supabase
      .from("deck_folders")
      .update({ name: newName.trim() })
      .eq("id", folderId)
      .eq("user_id", user.id);

    if (error) {
      console.error("Error renaming folder:", error);
      return {
        success: false,
        error: "Failed to rename folder",
      };
    }

    revalidatePath("/decklist/my-decks");

    return {
      success: true,
      message: "Folder renamed successfully",
    };
  } catch (error) {
    console.error("Error in renameFolderAction:", error);
    return {
      success: false,
      error: "An unexpected error occurred",
    };
  }
}

/**
 * Delete a folder
 */
export async function deleteFolderAction(folderId: string) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error: "You must be logged in to delete a folder",
      };
    }

    // Collect the decks in this folder so we can cascade-delete them and
    // invalidate their public caches (card rows cascade-delete via FK).
    const { data: decksInFolder, error: checkError } = await supabase
      .from("decks")
      .select("id")
      .eq("folder_id", folderId)
      .eq("user_id", user.id);

    if (checkError) {
      console.error("Error checking folder contents:", checkError);
      return {
        success: false,
        error: "Failed to delete folder",
      };
    }

    // Delete every deck inside the folder (their cards cascade-delete via FK).
    if (decksInFolder && decksInFolder.length > 0) {
      const { error: decksError } = await supabase
        .from("decks")
        .delete()
        .eq("folder_id", folderId)
        .eq("user_id", user.id);

      if (decksError) {
        console.error("Error deleting decks in folder:", decksError);
        return {
          success: false,
          error: "Failed to delete folder",
        };
      }
    }

    // Delete the folder itself
    const { error } = await supabase
      .from("deck_folders")
      .delete()
      .eq("id", folderId)
      .eq("user_id", user.id);

    if (error) {
      console.error("Error deleting folder:", error);
      return {
        success: false,
        error: "Failed to delete folder",
      };
    }

    revalidatePath("/decklist/my-decks");
    revalidateTag("public-decks-list");
    for (const deck of decksInFolder ?? []) {
      revalidateTag(`public-deck:${deck.id}`);
    }

    return {
      success: true,
      message: "Folder and its decks deleted successfully",
    };
  } catch (error) {
    console.error("Error in deleteFolderAction:", error);
    return {
      success: false,
      error: "An unexpected error occurred",
    };
  }
}

/**
 * Set a folder's visibility. Sharing is view-only: visitors see the folder's
 * unlisted + public decks at /decklist/folders/<id>. Public (listed) needs a
 * username, same as decks.
 */
export async function setFolderVisibilityAction(folderId: string, visibility: DeckVisibility) {
  try {
    if (!["private", "unlisted", "public"].includes(visibility)) {
      return { success: false, error: "Invalid visibility" };
    }

    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "You must be logged in to share a folder" };
    }

    if (visibility === "public") {
      const { data: profile } = await supabase
        .from("profiles")
        .select("username")
        .eq("id", user.id)
        .single();

      if (!profile?.username) {
        return { success: false, needsUsername: true };
      }
    }

    const { error } = await supabase
      .from("deck_folders")
      .update({ visibility })
      .eq("id", folderId)
      .eq("user_id", user.id);

    if (error) {
      console.error("Error setting folder visibility:", error);
      return { success: false, error: "Failed to update folder visibility" };
    }

    revalidatePath("/decklist/my-decks");
    revalidatePath(`/decklist/folders/${folderId}`);
    revalidatePath("/decklist/community");

    return { success: true, visibility };
  } catch (error) {
    console.error("Error in setFolderVisibilityAction:", error);
    return { success: false, error: "An unexpected error occurred" };
  }
}

export interface SharedFolder {
  id: string;
  name: string;
  visibility: DeckVisibility;
  user_id: string;
  username: string | null;
  created_at: string;
  /** Decks a visitor can see (unlisted + public). */
  deck_count: number;
}

/**
 * Load one folder for its share page. RLS returns it only to the owner or when
 * it isn't private, so a null folder means "not found" for visitors.
 * `privateDeckCount` is only filled in for the owner (decks visitors can't see).
 */
export async function loadSharedFolderAction(folderId: string) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    const { data: folder } = await supabase
      .from("deck_folders")
      .select("id, name, visibility, user_id, created_at")
      .eq("id", folderId)
      .maybeSingle();

    if (!folder) return { success: false as const, error: "Folder not found" };

    const isOwner = user?.id === folder.user_id;

    const [{ data: profile }, { count: deckCount }, privateResult] = await Promise.all([
      supabase.from("profiles").select("username").eq("id", folder.user_id).maybeSingle(),
      // Only the owner's own decks, like the folder page (see ownsFolder).
      supabase
        .from("decks")
        .select("id", { count: "exact", head: true })
        .eq("folder_id", folderId)
        .eq("user_id", folder.user_id)
        .in("visibility", ["unlisted", "public"]),
      isOwner
        ? supabase
            .from("decks")
            .select("id", { count: "exact", head: true })
            .eq("folder_id", folderId)
            .eq("user_id", folder.user_id)
            .eq("visibility", "private")
        : Promise.resolve({ count: 0 }),
    ]);

    return {
      success: true as const,
      folder: {
        ...folder,
        username: profile?.username ?? null,
        deck_count: deckCount ?? 0,
      } as SharedFolder,
      isOwner,
      currentUserId: user?.id,
      privateDeckCount: privateResult.count ?? 0,
    };
  } catch (error) {
    console.error("Error in loadSharedFolderAction:", error);
    return { success: false as const, error: "An unexpected error occurred" };
  }
}

/**
 * Public folders for the Community Decks strip and the sitemap, newest first.
 * Folders with no visible decks are left out.
 */
export async function loadPublicFoldersAction(params: { username?: string; limit?: number } = {}) {
  try {
    const supabase = await createClient();
    const { username, limit = 12 } = params;

    let query = supabase
      .from("deck_folders")
      .select("id, name, visibility, user_id, created_at")
      .eq("visibility", "public")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (username && username.trim()) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("id")
        .eq("username", username.trim())
        .maybeSingle();
      if (!profile) return { success: true, folders: [] as SharedFolder[] };
      query = query.eq("user_id", profile.id);
    }

    const { data: folders, error } = await query;
    if (error) {
      console.error("Error loading public folders:", error);
      return { success: false, error: "Failed to load folders", folders: [] as SharedFolder[] };
    }
    if (!folders || folders.length === 0) return { success: true, folders: [] as SharedFolder[] };

    const folderIds = folders.map((f) => f.id);
    const userIds = [...new Set(folders.map((f) => f.user_id))];
    const [{ data: deckRows }, { data: profiles }] = await Promise.all([
      supabase
        .from("decks")
        .select("folder_id, user_id")
        .in("folder_id", folderIds)
        .in("visibility", ["unlisted", "public"]),
      supabase.from("profiles").select("id, username").in("id", userIds),
    ]);

    const ownerByFolder = new Map(folders.map((f) => [f.id, f.user_id]));
    const counts = new Map<string, number>();
    for (const row of deckRows || []) {
      // A deck filed into someone else's folder is not theirs to show (see ownsFolder).
      if (row.user_id !== ownerByFolder.get(row.folder_id)) continue;
      counts.set(row.folder_id, (counts.get(row.folder_id) || 0) + 1);
    }
    const usernameMap = new Map((profiles || []).map((p: any) => [p.id, p.username]));

    return {
      success: true,
      folders: folders
        .map((f) => ({
          ...f,
          username: usernameMap.get(f.user_id) ?? null,
          deck_count: counts.get(f.id) || 0,
        }))
        .filter((f) => f.deck_count > 0) as SharedFolder[],
    };
  } catch (error) {
    console.error("Error in loadPublicFoldersAction:", error);
    return { success: false, error: "An unexpected error occurred", folders: [] as SharedFolder[] };
  }
}

/**
 * Move a deck to a folder (or remove from folder)
 */
/**
 * Toggle a deck's public/private status
 */
export async function setDeckVisibilityAction(
  deckId: string,
  visibility: DeckVisibility,
) {
  try {
    if (!["private", "unlisted", "public"].includes(visibility)) {
      return { success: false, error: "Invalid visibility" };
    }

    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error: "You must be logged in to change deck visibility",
      };
    }

    const isShared = visibility === "unlisted" || visibility === "public";

    // Listing a deck publicly requires a username (shown as attribution in the
    // community gallery). Unlisted/private don't require one.
    if (visibility === "public") {
      const { data: profile } = await supabase
        .from("profiles")
        .select("username")
        .eq("id", user.id)
        .single();

      if (!profile?.username) {
        return { success: false, needsUsername: true };
      }
    }

    // Writing `visibility` fires the trigger that mirrors `is_public`.
    const updatePayload: Record<string, unknown> = { visibility };

    // When the deck becomes viewable (unlisted or public), auto-set default
    // preview cards if none are set — they power the share-link OG image.
    if (isShared) {
      const { data: existingDeck } = await supabase
        .from("decks")
        .select("preview_card_1, preview_card_2")
        .eq("id", deckId)
        .eq("user_id", user.id)
        .single();

      if (!existingDeck?.preview_card_1 && !existingDeck?.preview_card_2) {
        const { data: deckCards } = await supabase
          .from("deck_cards")
          .select("card_img_file")
          .eq("deck_id", deckId)
          .eq("zone", "main")
          .not("card_img_file", "is", null)
          .limit(2);

        if (deckCards && deckCards.length > 0) {
          updatePayload.preview_card_1 = deckCards[0].card_img_file ?? null;
          updatePayload.preview_card_2 = deckCards[1]?.card_img_file ?? null;
        }
      }
    }

    const { error } = await supabase
      .from("decks")
      .update(updatePayload)
      .eq("id", deckId)
      .eq("user_id", user.id);

    if (error) {
      console.error("Error setting deck visibility:", error);
      return {
        success: false,
        error: "Failed to update deck visibility",
      };
    }

    revalidatePath("/decklist/my-decks");
    revalidatePath(`/decklist/${deckId}`);
    revalidateTag("public-decks-list");
    revalidateTag(`public-deck:${deckId}`);

    const message =
      visibility === "public"
        ? "Deck is now public"
        : visibility === "unlisted"
          ? "Deck is now unlisted — anyone with the link can view it"
          : "Deck is now private";

    return { success: true, visibility, message };
  } catch (error) {
    console.error("Error in setDeckVisibilityAction:", error);
    return {
      success: false,
      error: "An unexpected error occurred",
    };
  }
}

/**
 * Backward-compatible binary toggle. Maps the old public/private boolean onto
 * the three-state visibility model. New UI should call setDeckVisibilityAction.
 */
export async function toggleDeckPublicAction(deckId: string, isPublic: boolean) {
  return setDeckVisibilityAction(deckId, isPublic ? "public" : "private");
}

/**
 * Set the visibility of many decks at once (My Decks bulk action). Same rules
 * as setDeckVisibilityAction: public needs a username, and shared decks get
 * default preview cards if they have none.
 */
export async function setDecksVisibilityAction(
  deckIds: string[],
  visibility: DeckVisibility,
) {
  try {
    if (!["private", "unlisted", "public"].includes(visibility)) {
      return { success: false, error: "Invalid visibility" };
    }
    if (deckIds.length === 0) return { success: true, visibility };

    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error: "You must be logged in to change deck visibility",
      };
    }

    if (visibility === "public") {
      const { data: profile } = await supabase
        .from("profiles")
        .select("username")
        .eq("id", user.id)
        .single();

      if (!profile?.username) {
        return { success: false, needsUsername: true };
      }
    }

    // Writing `visibility` fires the trigger that mirrors `is_public`.
    const { error } = await supabase
      .from("decks")
      .update({ visibility })
      .in("id", deckIds)
      .eq("user_id", user.id);

    if (error) {
      console.error("Error setting decks visibility:", error);
      return { success: false, error: "Failed to update deck visibility" };
    }

    // Shared decks without preview cards get the first two main-deck images,
    // which power the share-link OG image.
    if (visibility !== "private") {
      const { data: bare } = await supabase
        .from("decks")
        .select("id")
        .in("id", deckIds)
        .eq("user_id", user.id)
        .is("preview_card_1", null)
        .is("preview_card_2", null);

      await Promise.all(
        (bare ?? []).map(async ({ id }) => {
          const { data: deckCards } = await supabase
            .from("deck_cards")
            .select("card_img_file")
            .eq("deck_id", id)
            .eq("zone", "main")
            .not("card_img_file", "is", null)
            .limit(2);
          if (!deckCards || deckCards.length === 0) return;
          await supabase
            .from("decks")
            .update({
              preview_card_1: deckCards[0].card_img_file ?? null,
              preview_card_2: deckCards[1]?.card_img_file ?? null,
            })
            .eq("id", id)
            .eq("user_id", user.id);
        }),
      );
    }

    revalidatePath("/decklist/my-decks");
    revalidateTag("public-decks-list");
    for (const id of deckIds) {
      revalidatePath(`/decklist/${id}`);
      revalidateTag(`public-deck:${id}`);
    }

    return { success: true, visibility };
  } catch (error) {
    console.error("Error in setDecksVisibilityAction:", error);
    return { success: false, error: "An unexpected error occurred" };
  }
}

/**
 * Load a public deck by ID (no auth required for public decks)
 */
export async function loadPublicDeckAction(deckId: string) {
  try {
    const supabase = await createClient();

    // Check if current user is authenticated (optional)
    const {
      data: { user },
    } = await supabase.auth.getUser();

    // Load deck
    const { data: deck, error: deckError } = await supabase
      .from("decks")
      .select("*")
      .eq("id", deckId)
      .single();

    if (deckError || !deck) {
      return {
        success: false,
        error: "Deck not found",
        deck: null,
      };
    }

    const isOwner = user?.id === deck.user_id;

    // If not public and not owner, deny access
    if (!deck.is_public && !isOwner) {
      return {
        success: false,
        error: "This deck is private",
        deck: null,
      };
    }

    // Load deck cards — Supabase defaults to 1000 rows max, so we must
    // paginate to ensure large decks (e.g. cubes with 1700+ entries) are fully loaded.
    let cards: any[] = [];
    {
      const PAGE_SIZE = 1000;
      let offset = 0;
      let hasMore = true;
      while (hasMore) {
        const { data: batch, error: batchError } = await supabase
          .from("deck_cards")
          .select("*")
          .eq("deck_id", deckId)
          .order("card_name")
          .range(offset, offset + PAGE_SIZE - 1);

        if (batchError) {
          console.error("Error loading deck cards:", batchError);
          return {
            success: false,
            error: "Failed to load deck cards",
            deck: null,
          };
        }

        cards = cards.concat(batch || []);
        hasMore = (batch?.length || 0) === PAGE_SIZE;
        offset += PAGE_SIZE;
      }
    }

    // Fetch username for the deck creator
    const { data: profile } = await supabase
      .from("profiles")
      .select("username")
      .eq("id", deck.user_id)
      .single();

    // Fetch tags for this deck
    const { data: deckTagRows } = await supabase
      .from("deck_tags")
      .select("tag_id, global_tags(id, name, color)")
      .eq("deck_id", deckId);

    const tags = (deckTagRows || [])
      .map((row: any) => row.global_tags)
      .filter(Boolean);

    // Stamp last_played_at for owner's decks (fire-and-forget)
    if (isOwner) {
      supabase
        .from("decks")
        .update({ last_played_at: new Date().toISOString() })
        .eq("id", deckId)
        .then(() => {});
    }

    // Fetch total and budget prices, plus any tournament this deck is the
    // published copy of (null for every ordinary community deck).
    let totalPrice: number | null = null;
    let budgetPrice: number | null = null;
    let tournament: DeckTournamentContext | null = null;
    {
      const [priceResult, budgetResult, tournamentResult] = await Promise.all([
        supabase.rpc("get_deck_total_prices", { deck_ids: [deckId] }),
        supabase.rpc("get_deck_budget_prices", { deck_ids: [deckId] }),
        loadDeckTournamentContext(deckId),
      ]);
      if (priceResult.data?.[0]?.total_price > 0) {
        totalPrice = parseFloat(priceResult.data[0].total_price);
      }
      if (budgetResult.data?.[0]?.budget_price > 0) {
        budgetPrice = parseFloat(budgetResult.data[0].budget_price);
      }
      tournament = tournamentResult;
    }

    return {
      success: true,
      deck: {
        ...deck,
        username: profile?.username || null,
        cards: cards || [],
        tags,
        total_price: totalPrice,
        budget_price: budgetPrice,
        tournament,
      },
      isOwner,
    };
  } catch (error) {
    console.error("Error in loadPublicDeckAction:", error);
    return {
      success: false,
      error: "An unexpected error occurred",
      deck: null,
    };
  }
}

/**
 * Record one view of a shared deck. Kept out of loadPublicDeckAction so the
 * read path has no side effects: generateMetadata loads the deck for every
 * link unfurl, and a bot's fetch is not a view. The deck page fires this once
 * per tab session. The write goes through a definer RPC (migration 108) because
 * the viewer's own RLS client has no UPDATE right on someone else's deck.
 */
export async function recordDeckViewAction(deckId: string) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    // Owners don't count as viewers of their own deck.
    if (user) {
      const { data: deck } = await supabase
        .from("decks")
        .select("user_id")
        .eq("id", deckId)
        .single();
      if (deck?.user_id === user.id) return;
    }

    await supabase.rpc("increment_deck_view_count", { p_deck_id: deckId });
  } catch (error) {
    console.error("Error in recordDeckViewAction:", error);
  }
}

/**
 * Copy a public deck to the current user's library
 */
export async function copyPublicDeckAction(sourceDeckId: string) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error: "You must be logged in to copy a deck",
      };
    }

    // Load the source deck
    const { data: sourceDeck, error: deckError } = await supabase
      .from("decks")
      .select("*")
      .eq("id", sourceDeckId)
      .single();

    if (deckError || !sourceDeck) {
      return {
        success: false,
        error: "Source deck not found",
      };
    }

    // Must be public or owned by caller
    if (!sourceDeck.is_public && sourceDeck.user_id !== user.id) {
      return {
        success: false,
        error: "You don't have permission to copy this deck",
      };
    }

    // Load source deck cards — paginate past Supabase's default 1000-row limit
    let sourceCards: any[] = [];
    {
      const PAGE_SIZE = 1000;
      let offset = 0;
      let hasMore = true;
      while (hasMore) {
        const { data: batch, error: batchError } = await supabase
          .from("deck_cards")
          .select("*")
          .eq("deck_id", sourceDeckId)
          .range(offset, offset + PAGE_SIZE - 1);

        if (batchError) {
          return {
            success: false,
            error: "Failed to load source deck cards",
          };
        }

        sourceCards = sourceCards.concat(batch || []);
        hasMore = (batch?.length || 0) === PAGE_SIZE;
        offset += PAGE_SIZE;
      }
    }

    // Create the copy
    const saveResult = await saveDeckAction({
      name: `${sourceDeck.name} (Copy)`,
      format: sourceDeck.format,
      paragon: sourceDeck.paragon,
      previewCard1: sourceDeck.preview_card_1 ?? null,
      previewCard2: sourceDeck.preview_card_2 ?? null,
      cards: (sourceCards || []).map((card: any) => ({
        card_name: card.card_name,
        card_set: card.card_set,
        card_img_file: card.card_img_file,
        quantity: card.quantity,
        zone: card.zone,
      })),
    });

    if (!saveResult.success) {
      return {
        success: false,
        error: saveResult.error || "Failed to copy deck",
      };
    }

    revalidatePath("/decklist/my-decks");

    return {
      success: true,
      deckId: saveResult.deckId,
      message: "Deck copied to your library",
    };
  } catch (error) {
    console.error("Error in copyPublicDeckAction:", error);
    return {
      success: false,
      error: "An unexpected error occurred",
    };
  }
}

export async function moveDeckToFolderAction(deckId: string, folderId: string | null) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return {
        success: false,
        error: "You must be logged in to move a deck",
      };
    }

    if (folderId && !(await ownsFolder(supabase, folderId, user.id))) {
      return { success: false, error: "Folder not found" };
    }

    const { error } = await supabase
      .from("decks")
      .update({ folder_id: folderId })
      .eq("id", deckId)
      .eq("user_id", user.id);

    if (error) {
      console.error("Error moving deck:", error);
      return {
        success: false,
        error: "Failed to move deck",
      };
    }

    revalidatePath("/decklist/my-decks");

    return {
      success: true,
      message: folderId ? "Deck moved to folder" : "Deck removed from folder",
    };
  } catch (error) {
    console.error("Error in moveDeckToFolderAction:", error);
    return {
      success: false,
      error: "An unexpected error occurred",
    };
  }
}

/**
 * Load public decks for the community browse page
 */
export interface LoadPublicDecksParams {
  page?: number;
  pageSize?: number;
  sort?: "newest" | "most_viewed" | "name";
  format?: string;
  /** Format family; when present it is applied instead of `format`. */
  family?: "T1" | "T2" | "Paragon";
  search?: string;
  username?: string;
  tagIds?: string[];
  cardNames?: string[];
  tournamentOnly?: boolean;
  /** Main-deck card count bounds, inclusive (decks.card_count). */
  minCards?: number;
  maxCards?: number;
  /**
   * A shared folder's decks: unlisted + public decks in that folder instead
   * of public decks site-wide. Returns nothing unless the folder is readable
   * (owner, or visibility isn't private).
   */
  folderId?: string;
}

export async function loadPublicDecksAction(params: LoadPublicDecksParams = {}) {
  try {
    const supabase = await createClient();
    const {
      page = 1,
      pageSize = 24,
      sort = "newest",
      format,
      family,
      search,
      username,
      tagIds,
      cardNames,
      tournamentOnly,
      minCards,
      maxCards,
      folderId,
    } = params;

    const offset = (page - 1) * pageSize;

    // If tournament-only filter, resolve published deck IDs first
    let tournamentDeckIds: string[] | null = null;
    if (tournamentOnly) {
      const { data: tdRows } = await supabase
        .from("tournament_decklists")
        .select("published_deck_id, tournaments!inner(decklists_published)")
        .eq("tournaments.decklists_published", true)
        .not("published_deck_id", "is", null);
      tournamentDeckIds = [...new Set((tdRows || []).map((r: any) => r.published_deck_id).filter(Boolean))];
      if (tournamentDeckIds.length === 0) {
        return { success: true, decks: [], totalCount: 0 };
      }
    }

    // If tag filtering is requested, resolve the matching deck IDs first
    let tagFilteredDeckIds: string[] | null = null;
    if (tagIds && tagIds.length > 0) {
      const { data: tagRows } = await supabase
        .from("deck_tags")
        .select("deck_id")
        .in("tag_id", tagIds);
      // OR logic: any deck that has at least one of the selected tags
      tagFilteredDeckIds = [...new Set((tagRows || []).map((r: any) => r.deck_id))];
      if (tagFilteredDeckIds.length === 0) {
        return { success: true, decks: [], totalCount: 0 };
      }
    }

    // If card filtering is requested, resolve the matching deck IDs first.
    // AND logic: a deck must contain every selected card (names come from
    // autocomplete, so exact match). One query per card keeps each result
    // set small and well under row limits.
    let cardFilteredDeckIds: string[] | null = null;
    if (cardNames && cardNames.length > 0) {
      const perCardResults = await Promise.all(
        cardNames.map((name) =>
          supabase.from("deck_cards").select("deck_id").eq("card_name", name)
        )
      );
      let intersected: Set<string> | null = null;
      for (const { data: rows } of perCardResults) {
        const ids = new Set((rows || []).map((r: any) => r.deck_id as string));
        intersected = intersected
          ? new Set([...intersected].filter((id) => ids.has(id)))
          : ids;
      }
      cardFilteredDeckIds = [...(intersected || [])];
      if (cardFilteredDeckIds.length === 0) {
        return { success: true, decks: [], totalCount: 0 };
      }
    }

    let query = supabase
      .from("decks")
      .select("id, name, description, format, paragon, card_count, view_count, preview_card_1, preview_card_2, user_id, created_at, updated_at, is_legal", { count: "exact" });

    if (folderId) {
      // RLS hides private folders from non-owners, so this is the share gate.
      const { data: folder } = await supabase
        .from("deck_folders")
        .select("id, user_id")
        .eq("id", folderId)
        .maybeSingle();
      if (!folder) return { success: true, decks: [], totalCount: 0 };
      // Only the owner's own decks (see ownsFolder).
      query = query
        .eq("folder_id", folderId)
        .eq("user_id", folder.user_id)
        .in("visibility", ["unlisted", "public"]);
    } else {
      query = query.eq("visibility", "public");
    }

    if (tagFilteredDeckIds) {
      query = query.in("id", tagFilteredDeckIds);
    }

    if (cardFilteredDeckIds) {
      query = query.in("id", cardFilteredDeckIds);
    }

    if (tournamentDeckIds) {
      query = query.in("id", tournamentDeckIds);
    }

    if (minCards != null) query = query.gte("card_count", minCards);
    if (maxCards != null) query = query.lte("card_count", maxCards);

    if (family) {
      const filter = deckFamilyFilterFor(family);
      if (filter.kind === "or") query = query.or(filter.clause);
      else if (filter.kind === "in") query = query.in("format", filter.values);
      else query = query.eq("format", filter.value);
    } else if (format) {
      // Shared with lib/api/cache.ts's v1 API so both sites apply the exact
      // same PostgREST filter shape — see that file's __tests__/cache.test.ts
      // for the byte-for-byte proof of the raw or() clause's encoding.
      const filter = deckFormatFilterFor(format);
      if (filter.kind === "or") query = query.or(filter.clause);
      else if (filter.kind === "in") query = query.in("format", filter.values);
      else query = query.eq("format", filter.value);
    }

    // Filter by exact username (e.g. clicking a username link)
    if (username && username.trim()) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("id")
        .eq("username", username.trim())
        .single();
      if (profile) {
        query = query.eq("user_id", profile.id);
      } else {
        // No user with that username — return empty
        return { success: true, decks: [], totalCount: 0 };
      }
    }

    // Search by deck name, username, or tournament name
    if (search && search.trim()) {
      const term = search.trim();
      // Find user IDs matching the search term
      const { data: matchingProfiles } = await supabase
        .from("profiles")
        .select("id")
        .ilike("username", `%${term}%`);
      const matchingUserIds = (matchingProfiles || []).map((p: any) => p.id);

      // Find published deck IDs from tournaments matching the search term
      const { data: tournamentDeckRows } = await supabase
        .from("tournament_decklists")
        .select("published_deck_id, tournaments!inner(name, decklists_published)")
        .eq("tournaments.decklists_published", true)
        .not("published_deck_id", "is", null)
        .ilike("tournaments.name", `%${term}%`);
      const tournamentDeckIds = [...new Set((tournamentDeckRows || []).map((r: any) => r.published_deck_id).filter(Boolean))];

      const orClauses: string[] = [`name.ilike.%${term}%`];
      if (matchingUserIds.length > 0) {
        orClauses.push(`user_id.in.(${matchingUserIds.join(",")})`);
      }
      if (tournamentDeckIds.length > 0) {
        orClauses.push(`id.in.(${tournamentDeckIds.join(",")})`);
      }
      query = query.or(orClauses.join(","));
    }

    switch (sort) {
      case "most_viewed":
        query = query.order("view_count", { ascending: false, nullsFirst: false });
        break;
      case "name":
        query = query.order("name", { ascending: true });
        break;
      case "newest":
      default:
        query = query.order("updated_at", { ascending: false });
        break;
    }

    query = query.range(offset, offset + pageSize - 1);

    const { data: decks, error, count } = await query;

    if (error) {
      console.error("Error loading public decks:", error);
      return { success: false, error: "Failed to load community decks", decks: [], totalCount: 0 };
    }

    // Fetch usernames for all deck creators
    const userIds = [...new Set((decks || []).map((d: any) => d.user_id).filter(Boolean))];
    let usernameMap = new Map<string, string>();
    if (userIds.length > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, username")
        .in("id", userIds);
      usernameMap = new Map((profiles || []).map((p: any) => [p.id, p.username]));
    }
    // Batch-fetch tags for all returned decks
    const deckIds = (decks || []).map((d: any) => d.id).filter(Boolean);
    let tagsMap = new Map<string, GlobalTag[]>();
    if (deckIds.length > 0) {
      const { data: tagRows } = await supabase
        .from("deck_tags")
        .select("deck_id, global_tags(id, name, color)")
        .in("deck_id", deckIds);
      for (const row of (tagRows || []) as any[]) {
        if (!row.global_tags) continue;
        const existing = tagsMap.get(row.deck_id) || [];
        existing.push(row.global_tags as unknown as GlobalTag);
        tagsMap.set(row.deck_id, existing);
      }
    }

    // Batch-fetch total prices and budget prices for all returned decks
    let priceMap = new Map<string, number>();
    let budgetPriceMap = new Map<string, number>();
    if (deckIds.length > 0) {
      const [priceResult, budgetResult] = await Promise.all([
        supabase.rpc("get_deck_total_prices", { deck_ids: deckIds }),
        supabase.rpc("get_deck_budget_prices", { deck_ids: deckIds }),
      ]);

      if (priceResult.error) {
        console.error("Error fetching deck prices:", priceResult.error);
      }
      for (const row of (priceResult.data || []) as any[]) {
        if (row.total_price > 0) {
          priceMap.set(row.deck_id, parseFloat(row.total_price));
        }
      }

      if (budgetResult.error) {
        console.error("Error fetching budget prices:", budgetResult.error);
      }
      for (const row of (budgetResult.data || []) as any[]) {
        if (row.budget_price > 0) {
          budgetPriceMap.set(row.deck_id, parseFloat(row.budget_price));
        }
      }
    }

    // Batch-fetch tournament placement data for returned decks
    let tournamentMap = new Map<string, { tournament_name: string; placement: number | null; deck_format: string | null; participant_count: number }>();
    if (deckIds.length > 0) {
      const { data: tdRows } = await supabase
        .from("tournament_decklists")
        .select(`
          deck_id,
          published_deck_id,
          participant_id,
          tournaments!inner (
            id,
            name,
            decklists_published,
            deck_format
          ),
          participants!inner (
            place,
            tournament_id
          )
        `)
        .in("published_deck_id", deckIds);

      if (tdRows && tdRows.length > 0) {
        // Get unique tournament IDs that are published
        const publishedRows = (tdRows as any[]).filter((r: any) => r.tournaments?.decklists_published);
        const tournamentIds = [...new Set(publishedRows.map((r: any) => r.tournaments?.id).filter(Boolean))];

        // Fetch participant counts in parallel (one query per tournament, all concurrent)
        const countMap = new Map<string, number>();
        if (tournamentIds.length > 0) {
          const countResults = await Promise.all(
            tournamentIds.map((tid) =>
              supabase
                .from("participants")
                .select("id", { count: "exact", head: true })
                .eq("tournament_id", tid)
                .then(({ count }) => ({ tid, count: count || 0 }))
            )
          );
          for (const { tid, count } of countResults) {
            countMap.set(tid, count);
          }
        }

        for (const row of publishedRows) {
          const tid = row.tournaments?.id;
          // Map by published_deck_id since that's the public deck visible on community page
          tournamentMap.set(row.published_deck_id, {
            tournament_name: row.tournaments?.name || "Tournament",
            placement: row.participants?.place ?? null,
            deck_format: row.tournaments?.deck_format || null,
            participant_count: countMap.get(tid) || 0,
          });
        }
      }
    }

    const decksWithUsername = (decks || []).map((d: any) => {
      const tournament = tournamentMap.get(d.id);
      return {
        ...d,
        username: usernameMap.get(d.user_id) || null,
        tags: tagsMap.get(d.id) || [],
        total_price: priceMap.get(d.id) || null,
        budget_price: budgetPriceMap.get(d.id) || null,
        tournament: tournament || null,
      };
    });

    return { success: true, decks: decksWithUsername, totalCount: count || 0 };
  } catch (error) {
    console.error("Error in loadPublicDecksAction:", error);
    return { success: false, error: "An unexpected error occurred", decks: [], totalCount: 0 };
  }
}

/**
 * Autocomplete card names for the community card filter.
 * Searches deck_cards of public decks (enforced by RLS).
 */
export async function loadCardSuggestionsAction(search: string) {
  try {
    const term = (search || "").trim().replace(/[%_]/g, "");
    if (term.length < 2) {
      return { success: true, suggestions: [] as string[] };
    }
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("deck_cards")
      .select("card_name")
      .ilike("card_name", `%${term}%`)
      .limit(500);
    if (error) {
      console.error("Error loading card suggestions:", error);
      return { success: false, suggestions: [] as string[] };
    }
    const unique = [...new Set((data || []).map((r: any) => r.card_name as string))].sort();
    return { success: true, suggestions: unique.slice(0, 15) };
  } catch (error) {
    console.error("Error in loadCardSuggestionsAction:", error);
    return { success: false, suggestions: [] as string[] };
  }
}

export async function renameDeckAction(deckId: string, name: string) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return { success: false, error: "Not authenticated" };

    const trimmed = name.trim();
    if (!trimmed) return { success: false, error: "Name cannot be empty" };

    const { error } = await supabase
      .from("decks")
      .update({ name: trimmed, updated_at: new Date().toISOString() })
      .eq("id", deckId)
      .eq("user_id", user.id);

    if (error) return { success: false, error: "Failed to rename deck" };

    revalidatePath(`/decklist/${deckId}`);
    revalidatePath("/decklist/community");
    revalidatePath("/decklist/my-decks");
    revalidateTag("public-decks-list");
    revalidateTag(`public-deck:${deckId}`);
    return { success: true };
  } catch (error) {
    console.error("Error in renameDeckAction:", error);
    return { success: false, error: "An unexpected error occurred" };
  }
}

export async function updateDeckPreviewCardsAction(
  deckId: string,
  previewCard1: string | null,
  previewCard2: string | null
) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return { success: false, error: "Not authenticated" };

    const { error } = await supabase
      .from("decks")
      .update({ preview_card_1: previewCard1, preview_card_2: previewCard2 })
      .eq("id", deckId)
      .eq("user_id", user.id);

    if (error) return { success: false, error: "Failed to update cover cards" };

    revalidatePath(`/decklist/${deckId}`);
    revalidatePath("/decklist/community");
    return { success: true };
  } catch (error) {
    console.error("Error in updateDeckPreviewCardsAction:", error);
    return { success: false, error: "An unexpected error occurred" };
  }
}

/**
 * Pin a deck to the top of My Decks, or unpin it. Pinning refuses a fourth
 * deck; unpinning always succeeds. Not an edit: the updated_at trigger
 * ignores is_pinned (migration 131).
 */
export async function setDeckPinnedAction(deckId: string, pinned: boolean) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return { success: false, error: "Not authenticated" };

    if (pinned) {
      const { data: pinnedRows, error: countError } = await supabase
        .from("decks")
        .select("id")
        .eq("user_id", user.id)
        .eq("is_pinned", true);
      if (countError) {
        console.error("Error counting pinned decks:", countError);
        return { success: false, error: "Failed to pin deck" };
      }
      const others = (pinnedRows || []).filter((d: { id: string }) => d.id !== deckId);
      if (others.length >= MAX_PINNED_DECKS) {
        return { success: false, error: PIN_LIMIT_MESSAGE };
      }
    }

    const { data: updated, error } = await supabase
      .from("decks")
      .update({ is_pinned: pinned })
      .eq("id", deckId)
      .eq("user_id", user.id)
      .select("id");

    if (error) {
      console.error("Error setting deck pin:", error);
      return { success: false, error: pinned ? "Failed to pin deck" : "Failed to unpin deck" };
    }
    if (!updated || updated.length === 0) return { success: false, error: "Deck not found" };

    return { success: true };
  } catch (error) {
    console.error("Error in setDeckPinnedAction:", error);
    return { success: false, error: "An unexpected error occurred" };
  }
}

/**
 * Set username for the current user
 */
export async function setUsernameAction(username: string) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Not authenticated" };
    }

    const trimmed = username.trim();

    if (trimmed.length < 3 || trimmed.length > 24) {
      return { success: false, error: "Username must be between 3 and 24 characters" };
    }

    if (!/^[a-zA-Z0-9_-]+$/.test(trimmed)) {
      return { success: false, error: "Username can only contain letters, numbers, underscores, and hyphens" };
    }

    // Check uniqueness for a friendlier error message
    const { data: existing } = await supabase
      .from("profiles")
      .select("id")
      .eq("username", trimmed)
      .neq("id", user.id)
      .single();

    if (existing) {
      return { success: false, error: "This username is already taken" };
    }

    // Upsert the profile (handles case where profile row might not exist)
    const { error } = await supabase
      .from("profiles")
      .upsert({ id: user.id, username: trimmed, updated_at: new Date().toISOString() });

    if (error) {
      if (error.code === "23505") {
        return { success: false, error: "This username is already taken" };
      }
      console.error("Error setting username:", error);
      return { success: false, error: "Failed to set username" };
    }

    return { success: true };
  } catch (error) {
    console.error("Error in setUsernameAction:", error);
    return { success: false, error: "An unexpected error occurred" };
  }
}

// ─── Tag types ────────────────────────────────────────────────────────────────

export interface GlobalTag {
  id: string;
  name: string;
  color: string;
}

/**
 * Load the full predefined tag list (public, no auth required)
 */
export async function loadGlobalTagsAction(): Promise<{ success: boolean; tags: GlobalTag[]; error?: string }> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("global_tags")
      .select("id, name, color")
      .order("name");
    if (error) return { success: false, tags: [], error: "Failed to load tags" };
    return { success: true, tags: data || [] };
  } catch {
    return { success: false, tags: [], error: "An unexpected error occurred" };
  }
}

/**
 * Replace all tags on a deck (owner only)
 */
export async function updateDeckTagsAction(deckId: string, tagIds: string[]) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return { success: false, error: "Not authenticated" };

    // Verify ownership
    const { data: deck } = await supabase
      .from("decks")
      .select("user_id")
      .eq("id", deckId)
      .single();
    if (!deck || deck.user_id !== user.id) return { success: false, error: "Not authorized" };

    // Delete existing tags then insert new set
    const { error: delError } = await supabase
      .from("deck_tags")
      .delete()
      .eq("deck_id", deckId);
    if (delError) return { success: false, error: "Failed to update tags" };

    if (tagIds.length > 0) {
      const { error: insError } = await supabase
        .from("deck_tags")
        .insert(tagIds.map((tag_id) => ({ deck_id: deckId, tag_id })));
      if (insError) return { success: false, error: "Failed to save tags" };
    }

    revalidatePath(`/decklist/${deckId}`);
    revalidatePath("/decklist/community");
    return { success: true };
  } catch {
    return { success: false, error: "An unexpected error occurred" };
  }
}

/**
 * Check if a username is available
 */
export async function checkUsernameAvailableAction(username: string) {
  try {
    const supabase = await createClient();
    const trimmed = username.trim();

    if (trimmed.length < 3) {
      return { available: false };
    }

    const { data } = await supabase
      .from("profiles")
      .select("id")
      .eq("username", trimmed)
      .single();

    return { available: !data };
  } catch {
    return { available: false };
  }
}

/**
 * Update a deck's description
 */
export async function updateDeckDescriptionAction(deckId: string, description: string) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return { success: false, error: "Not authenticated" };
    }

    const { error } = await supabase
      .from("decks")
      .update({ description: description || null })
      .eq("id", deckId)
      .eq("user_id", user.id);

    if (error) {
      console.error("Error updating description:", error);
      return { success: false, error: "Failed to update description" };
    }

    revalidatePath(`/decklist/${deckId}`);
    revalidateTag("public-decks-list");
    revalidateTag(`public-deck:${deckId}`);
    return { success: true };
  } catch (error) {
    console.error("Error in updateDeckDescriptionAction:", error);
    return { success: false, error: "An unexpected error occurred" };
  }
}

// ---------------------------------------------------------------------------
// Deck photo import hand-off
// ---------------------------------------------------------------------------

export type CreateDeckFromScanResult =
  | { ok: true; deckId: string }
  | { ok: false; code: "unauthorized" | "bad_request" | "save_failed" }
  | { ok: false; code: "illegal"; issues: DeckCheckResult["issues"] };

/**
 * Save a scanned deck through saveDeckAction, then record per-read outcomes on
 * scan_events. scan_events is SELECT-only for authenticated, so the outcome write
 * uses the service-role client, filtered by the verified user id. A failed outcome
 * write never fails the hand-off.
 */
export async function createDeckFromScanAction(input: {
  rows: SaveRow[];
  outcomesByScanId: Record<string, DeckOutcome[]>;
  name: string;
  format: "Type 1" | "Type 2";
  /**
   * A tournament's format, when the deck is being read to enter that event: the deck is checked against it
   * first and saved only if it is legal there, under that format, so a failed check leaves nothing behind.
   * Except in Paragon: a photo doesn't show the Paragon, so the deck is saved without one and the join asks the
   * player to choose it in the deck builder.
   */
  eventFormat?: FormatId;
}): Promise<CreateDeckFromScanResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, code: "unauthorized" };

  const payload = validateHandoff(input, isKnownCardKey);
  if (!payload) return { ok: false, code: "bad_request" };

  const cards = forceMainOnly(payload.rows, (r) => findCard(r.card_name, r.card_set, r.card_img_file)?.type);

  const eventFormat = input.eventFormat;
  if (eventFormat !== undefined) {
    if (!FORMAT_IDS.includes(eventFormat)) return { ok: false, code: "bad_request" };
    const toCheckCard = (r: SaveRow): DeckCheckCard => ({
      name: r.card_name,
      set: r.card_set,
      quantity: r.quantity,
      imgFile: r.card_img_file,
    });
    const result = await checkDeck(
      cards.filter((r) => r.zone === "main").map(toCheckCard),
      cards.filter((r) => r.zone === "reserve").map(toCheckCard),
      eventFormat,
    );
    // The same bar the join itself holds a deck to (lib/tournament/deckSubmission.ts).
    if (!result.valid || result.issues.some((i) => i.rule === "card-not-found"))
      return { ok: false, code: "illegal", issues: result.issues };
  }

  // With no event to enter, a deck of old cards is an Unlimited deck, not a Limited one full of illegal cards.
  const format = eventFormat ?? scanDeckFormat(payload.format, cards);
  const saved = await saveDeckAction({ name: payload.name, format, cards });
  if (!saved.success || !saved.deckId) return { ok: false, code: "save_failed" };

  await writeScanOutcomes(user.id, payload.outcomesByScanId);

  return { ok: true, deckId: saved.deckId };
}

/** What the player did with each read, written to the read's own scan_events row. Never throws: it only feeds the eval data. */
async function writeScanOutcomes(userId: string, outcomesByScanId: Record<string, DeckOutcome[]>): Promise<void> {
  try {
    const admin = getSupabaseAdmin();
    for (const [scanId, outcomes] of Object.entries(outcomesByScanId)) {
      const { error } = await admin
        .from("scan_events")
        .update({ outcomes })
        .eq("id", scanId)
        .eq("user_id", userId)
        .eq("mode", "deck");
      if (error) console.error("writeScanOutcomes: outcome write failed", scanId, error.message);
    }
  } catch (e) {
    console.error("writeScanOutcomes: outcome write failed", e);
  }
}

/**
 * Records a deck photo tray's outcomes when the hand-off is a deck-check PDF or deck image, not a saved deck:
 * the same write createDeckFromScanAction makes, so the correction queries see PDF-only use too.
 */
export async function recordScanOutcomesAction(
  outcomesByScanId: Record<string, DeckOutcome[]>,
): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false };
  await writeScanOutcomes(user.id, cleanOutcomes(outcomesByScanId, isKnownCardKey));
  return { ok: true };
}

