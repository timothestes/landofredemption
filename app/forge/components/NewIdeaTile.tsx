"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createCard } from "@/app/forge/lib/cards";

// The home page's "New idea": creates the card and opens the studio, the same call as
// New card on the Ideas page. createCard needs an elder, so render this only for elders
// and superadmins.
export default function NewIdeaTile() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onCreate() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await createCard("");
      if (r.ok === false) {
        setBusy(false);
        setError(r.error);
        return;
      }
      // Keep busy through navigation: a second tap would create a second card.
      router.push(`/forge/cards/${r.id}`);
    } catch {
      // A server action rejects when the network drops, rather than returning ok: false.
      setBusy(false);
      setError("Could not create card. Try again.");
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={onCreate}
        disabled={busy}
        className="block w-full rounded-lg border bg-card p-4 text-left shadow-sm transition-shadow hover:bg-muted/50 hover:shadow custom-tile [.custom_&]:border-primary/30"
      >
        <div className="font-medium">New idea</div>
        <div className="text-sm text-muted-foreground">
          {busy ? "Creating…" : "Sketch a card in your private ideas."}
        </div>
      </button>
      {error && <p className="mt-1 text-sm text-destructive">{error}</p>}
    </div>
  );
}
