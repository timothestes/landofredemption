"use client";

import { useId } from "react";
import {
  CARD_TYPES, ALIGNMENTS, CLASSES, ICONS, RARITIES, MULTI_BRIGADES, ICON_SIDES,
  toggleMultiBrigade, brigadeLabels, brigadeSides, toggleCardType, iconSide, defaultIconSide,
  type DesignCard, type Brigade, type ClassIconKind, type IconSide,
} from "@/app/forge/lib/designCard";
import { Checkbox } from "@/components/ui/checkbox";
import { isDualAlignment } from "@/app/forge/lib/frameAssets";
import StatInput from "./StatInput";
import IdentifiersInput from "./IdentifiersInput";
import {
  typeIconSrc, brigadeIconSrc, multiBrigadeIconSrc, glyphIconSrc,
  typeLabel, brigadeLabel,
} from "@/app/forge/lib/filterIcons";

type ClassName = (typeof CLASSES)[number];
type IconName = (typeof ICONS)[number];

const SIDE_LABEL: Record<IconSide, string> = { good: "Good side", evil: "Evil side", both: "Both sides" };
const SIDE_FIELD: Record<ClassIconKind, "warriorSide" | "weaponSide" | "territorySide"> = {
  Warrior: "warriorSide", Weapon: "weaponSide", Territory: "territorySide",
};

// Which side(s) of a Good/Evil card a class icon prints on — print does either side or both,
// per icon, so the card chooses (iconSide has the defaults). The default stores nothing.
function SideControl({ icon, snapshot, update }: {
  icon: ClassIconKind; snapshot: DesignCard; update: (patch: Partial<DesignCard>) => void;
}) {
  const current = iconSide(snapshot, icon);
  function choose(s: IconSide) {
    const patch: Partial<DesignCard> = {};
    patch[SIDE_FIELD[icon]] = s === defaultIconSide(icon) ? undefined : s;
    if (icon === "Territory") patch.territoryPlate = undefined; // retire #593's key as it is re-set
    update(patch);
  }
  return (
    <div className="mt-2">
      <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {icon} class icon
      </span>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${icon} class icon side`}>
        {ICON_SIDES.map((s) => {
          const selected = current === s;
          return (
            <button key={s} type="button" title={s} aria-pressed={selected} onClick={() => choose(s)}
              className={`min-h-11 rounded border px-3 py-1 text-xs font-medium transition-colors sm:min-h-0 sm:px-2 sm:text-[11px] sm:leading-[inherit] ${
                selected
                  ? "border-primary/40 bg-primary/15 text-primary"
                  : "border-transparent bg-muted/40 text-muted-foreground hover:border-border hover:bg-muted"
              }`}>
              {SIDE_LABEL[s]}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function toggle<T>(arr: T[] | undefined, v: T): T[] {
  const a = arr ?? [];
  return a.includes(v) ? a.filter((x) => x !== v) : [...a, v];
}

// One picker option, built like the deckbuilder's filter tiles: the art does the
// fast visual work and the label keeps it unambiguous. The label always shows —
// brigade color on its own isn't a safe signal — and `title` carries the value as
// it's stored. The art is lazy, so the ~35 images don't fetch ahead of being
// seen.
function Tile({ src, label, title, ariaLabel, selected, onClick }: {
  src: string; label: string; title: string; ariaLabel?: string;
  selected: boolean; onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} aria-pressed={selected} title={title} aria-label={ariaLabel}
      className={`flex min-w-[56px] flex-col items-center justify-end gap-1 rounded border px-2 py-1 transition-colors ${
        selected
          ? "border-primary/40 bg-primary/15"
          : "border-transparent bg-muted/40 hover:border-border hover:bg-muted"
      }`}>
      <img src={src} alt="" aria-hidden="true" loading="lazy" className="h-7 w-auto" />
      <span className={`whitespace-nowrap text-xs font-medium leading-none sm:text-[10px] ${
        selected ? "text-primary" : "text-muted-foreground"
      }`}>
        {label}
      </span>
    </button>
  );
}

// Structured, deck-relevant fields. The freeform text box stays the primary way to
// write a card; these give the deckbuilder/validator machine-readable data (type,
// brigade, stats, class, icons, identifiers, alignment). Every field is
// always editable so any card — including a brand-new idea with no type yet — can be
// filled out completely.
export default function CardDetailsFields({
  snapshot, update,
}: { snapshot: DesignCard; update: (patch: Partial<DesignCard>) => void }) {
  const types = snapshot.cardType ?? [];
  const goodEvil = snapshot.alignment === "Good_Evil";
  const identifiersId = useId();
  const artistId = useId();
  const numberId = useId();

  // The summary previews what's set, so a card stays readable at a glance with the block
  // closed.
  const preview = [
    ...types.map(typeLabel),
    ...brigadeLabels(snapshot.brigades ?? []).map(brigadeLabel),
    snapshot.strength || snapshot.toughness
      ? `${snapshot.strength ?? "—"}/${snapshot.toughness ?? "—"}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <details className="rounded-lg border bg-card" open>
      <summary className="cursor-pointer select-none px-4 py-3 text-sm font-medium">
        Card details
        <span className="ml-2 font-normal text-muted-foreground">
          {preview || "type, brigade, stats, identifiers…"}
        </span>
      </summary>
      <div className="space-y-4 px-4 pb-4">
      <p className="text-xs text-muted-foreground">
        Used for deck building — the builder reads these to categorize and validate the card.
      </p>

      {/* Type. Dominants and Fortresses show their good or evil art, following the
          alignment below. */}
      <div>
        <span className="mb-1 block text-sm font-medium">Type</span>
        <div className="flex flex-wrap gap-1.5">
          {CARD_TYPES.map((t) => (
            <Tile key={t}
              src={typeIconSrc(t, snapshot.alignment)}
              label={typeLabel(t)} title={t}
              selected={types.includes(t)}
              onClick={() => update(toggleCardType(snapshot, t))} />
          ))}
        </div>
      </div>

      {/* Alignment */}
      <label className="block">
        <span className="mb-1 block text-sm font-medium">Alignment</span>
        <select value={snapshot.alignment ?? ""}
          onChange={(e) => update({ alignment: (e.target.value || undefined) as DesignCard["alignment"] })}
          className="min-h-11 rounded-md border bg-background px-3 py-2 text-base sm:min-h-0 sm:text-sm">
          <option value="">—</option>
          {ALIGNMENTS.map((a) => <option key={a} value={a}>{a === "Good_Evil" ? "Good/Evil" : a}</option>)}
        </select>
      </label>

      {/* Rarity */}
      <label className="block">
        <span className="mb-1 block text-sm font-medium">Rarity</span>
        <select value={snapshot.rarity ?? ""}
          onChange={(e) => update({ rarity: e.target.value || undefined })}
          className="min-h-11 rounded-md border bg-background px-3 py-2 text-base sm:min-h-0 sm:text-sm">
          <option value="">—</option>
          {/* An imported/legacy value outside the curated list (e.g. "Legacy Rare")
              still needs a slot so we don't silently blank it out. */}
          {snapshot.rarity && !(RARITIES as readonly string[]).includes(snapshot.rarity) && (
            <option value={snapshot.rarity}>{snapshot.rarity}</option>
          )}
          {RARITIES.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </label>

      {/* Card number. Text, not a number input: Legacy reprints print L1-L4. */}
      <div>
        <label htmlFor={numberId} className="mb-1 block text-sm font-medium">Card number</label>
        <input id={numberId} value={snapshot.number ?? ""}
          onChange={(e) => update({ number: e.target.value.trim() || undefined })}
          placeholder="e.g. 12 or L1"
          className="min-h-11 w-32 rounded-md border bg-background px-3 py-2 text-base placeholder:text-sm sm:min-h-0 sm:text-sm" />
        <p className="mt-1 text-xs text-muted-foreground">
          As printed on the card. L1, L2… for Legacy reprints. Once every card in the set has one, the set is listed in this order.
        </p>
      </div>

      {/* Foil version */}
      <label className="flex min-h-11 items-start gap-2 sm:min-h-0">
        <Checkbox className="mt-0.5" checked={!!snapshot.hasFoil}
          onCheckedChange={(next) => update({ hasFoil: next === true ? true : undefined })} />
        <span>
          <span className="block text-sm font-medium">Has a foil version</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            Once the set is released, players can track foil copies of this card separately.
          </span>
        </span>
      </label>

      {/* Brigade, split by alignment so the two sets don't read as one 16-wide wrap.
          Each row's Multi tile selects (or clears) that whole set, which is how a
          printed "Multi" card is stored. Only sides that fit the card are offered
          (brigadeSides). A saved brigade from another side stays on screen until it is
          removed: an imported card, or one from before this rule, can't lose it unseen. */}
      <div>
        <span className="mb-1 block text-sm font-medium">Brigade</span>
        <p className="mb-2 text-xs text-muted-foreground">
          Pick every brigade the card has. Click one again to remove it.
        </p>
        <div className="space-y-2">
          {(["Good", "Evil"] as const).map((side) => {
            const selected = snapshot.brigades ?? [];
            const offered = brigadeSides(snapshot).includes(side);
            const tiles = MULTI_BRIGADES[side].filter((b) => offered || selected.includes(b));
            if (tiles.length === 0) return null;
            const multi = MULTI_BRIGADES[side].every((b) => selected.includes(b));
            return (
              <div key={side}>
                <span className="mb-1 block text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {side}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {offered && (
                    <Tile
                      src={multiBrigadeIconSrc(side)}
                      label="Multi" title={`${side} Multi`} ariaLabel={`${side} Multi`}
                      selected={multi}
                      onClick={() => update({ brigades: toggleMultiBrigade(snapshot.brigades, side) })} />
                  )}
                  {tiles.map((b) => (
                    <Tile key={b}
                      src={brigadeIconSrc(b)}
                      label={brigadeLabel(b)} title={b}
                      selected={selected.includes(b)}
                      onClick={() => update({ brigades: toggle<Brigade>(snapshot.brigades, b) })} />
                  ))}
                </div>
                {!offered && (
                  <p className="mt-1 text-xs text-amber-600 dark:text-amber-500">
                    Doesn&apos;t fit this card&apos;s type. Click to remove.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Strength / Toughness */}
      <div className="[&_input]:min-h-11 [&_input]:text-base sm:[&_input]:min-h-0 sm:[&_input]:text-sm">
        <div className="flex gap-3">
          {/* Wider than the input, for the note it can show underneath. */}
          <label className="block w-36">
            <span className="mb-1 block text-sm font-medium">Strength</span>
            <StatInput value={snapshot.strength} onCommit={(v) => update({ strength: v })} warnTwoSides={!isDualAlignment(snapshot)}
              className="w-24 rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
          <label className="block w-36">
            <span className="mb-1 block text-sm font-medium">Toughness</span>
            <StatInput value={snapshot.toughness} onCommit={(v) => update({ toughness: v })} warnTwoSides={!isDualAlignment(snapshot)}
              className="w-24 rounded-md border bg-background px-3 py-2 text-sm" />
          </label>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Dual-alignment or dual-sided? Enter both sides per stat as <span className="font-medium">6/0</span> (stored as 6 (0)). Use <span className="font-medium">X</span> for a variable value.
        </p>
      </div>

      {/* Class */}
      <div>
        <span className="mb-1 block text-sm font-medium">Class</span>
        <div className="flex flex-wrap gap-1.5">
          {CLASSES.map((c) => (
            <Tile key={c}
              src={glyphIconSrc(c)} label={c} title={c}
              selected={(snapshot.class ?? []).includes(c)}
              onClick={() => update({ class: toggle<ClassName>(snapshot.class, c) })} />
          ))}
        </div>
        {/* Side controls only once the alignment field says Good/Evil (not the preview's
            dual-frame rule), one per chosen class. */}
        {goodEvil && CLASSES.filter((c) => (snapshot.class ?? []).includes(c)).map((c) => (
          <SideControl key={c} icon={c} snapshot={snapshot} update={update} />
        ))}
      </div>

      {/* Icons — Territory / Star / Cloud */}
      <div>
        <span className="mb-1 block text-sm font-medium">Icons</span>
        <div className="flex flex-wrap gap-1.5">
          {ICONS.map((ic) => (
            <Tile key={ic}
              src={glyphIconSrc(ic)} label={ic} title={ic}
              selected={(snapshot.icons ?? []).includes(ic)}
              onClick={() => update({ icons: toggle<IconName>(snapshot.icons, ic) })} />
          ))}
        </div>
        {goodEvil && (snapshot.icons ?? []).includes("Territory") && (
          <SideControl icon="Territory" snapshot={snapshot} update={update} />
        )}
      </div>

      {/* Identifier(s) */}
      {/* A div, not a wrapping label: the "Make curly" line under the box is not part of its name. */}
      <div>
        <label htmlFor={identifiersId} className="mb-1 block text-sm font-medium">Identifier(s)</label>
        <IdentifiersInput
          id={identifiersId}
          value={snapshot.identifiers ?? []}
          onChange={(identifiers) => update({ identifiers })}
          placeholder="Comma-separated, e.g. Genesis, Patriarch"
          className="min-h-11 w-full rounded-md border bg-background px-3 py-2 text-base placeholder:text-sm sm:min-h-0 sm:text-sm" />
      </div>

      {/* Artist. A plain input, not QuoteInput: the deck builder's Artist search compares
          apostrophes as typed, so "O'Brien" has to stay straight. */}
      <div>
        <label htmlFor={artistId} className="mb-1 block text-sm font-medium">Artist</label>
        <input id={artistId} value={snapshot.artistCredit ?? ""}
          onChange={(e) => update({ artistCredit: e.target.value || undefined })}
          placeholder="Illustrator name, printed on the card"
          className="min-h-11 w-full rounded-md border bg-background px-3 py-2 text-base placeholder:text-sm sm:min-h-0 sm:text-sm" />
      </div>
      </div>
    </details>
  );
}
