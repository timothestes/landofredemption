"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { HexColorInput, HexColorPicker } from "react-colorful";
import { X } from "lucide-react";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";
import { cn } from "@/lib/utils";
import { JAYDEN_COLORS, isJaydenColors } from "@/lib/theme/customTheme";
import {
  setCustomColors,
  setCustomPanelOpen,
  startCustomColors,
  useCustomColors,
  useCustomPanelOpen,
} from "@/lib/theme/customThemeStore";

const PICKS = [
  { key: "main", label: "Main" },
  { key: "second", label: "Second" },
] as const;

/**
 * Colour controls for the Custom theme, opened from the theme menu. It sits in
 * the root layout and covers only a corner (a bottom sheet on phones), with no
 * overlay, so the page behind it shows each pick and can still be browsed.
 */
export function CustomThemePanel() {
  const { theme } = useTheme();
  const open = useCustomPanelOpen();

  useEffect(() => startCustomColors(), []);

  return open && theme === "custom" ? <Panel /> : null;
}

function Panel() {
  const colors = useCustomColors();
  const [editing, setEditing] = useState<"main" | "second">("main");
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => panelRef.current?.focus(), []);

  const setColor = (hex: string) => setCustomColors({ ...colors, [editing]: hex });

  return (
    <section
      ref={panelRef}
      role="dialog"
      aria-label="Custom theme colors"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") setCustomPanelOpen(false);
      }}
      className="fixed inset-x-0 bottom-0 z-[60] max-h-dvh overflow-y-auto overscroll-contain rounded-t-lg border border-border bg-popover p-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-popover-foreground shadow-lg outline-none sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-16 sm:max-h-[calc(100dvh-5rem)] sm:w-72 sm:rounded-lg sm:pb-4"
    >
      <div className="-mr-2 -mt-2 mb-2 flex items-center justify-between">
        <h2 className="text-sm font-semibold">Your colors</h2>
        <button
          type="button"
          aria-label="Close"
          onClick={() => setCustomPanelOpen(false)}
          className="flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground"
        >
          <X size={18} />
        </button>
      </div>

      <div className="mb-3 grid grid-cols-2 gap-2">
        {PICKS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            aria-pressed={editing === key}
            onClick={() => setEditing(key)}
            className={cn(
              "flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm transition-colors",
              editing === key ? "border-foreground" : "border-border text-muted-foreground hover:text-foreground",
            )}
          >
            <span className="h-5 w-5 shrink-0 rounded-full" style={{ backgroundColor: colors[key] }} />
            {label}
          </button>
        ))}
      </div>

      <HexColorPicker color={colors[editing]} onChange={setColor} style={{ width: "100%", height: 160 }} />

      <HexColorInput
        aria-label={`${editing === "main" ? "Main" : "Second"} color code`}
        color={colors[editing]}
        onChange={setColor}
        prefixed
        spellCheck={false}
        className="mt-3 h-10 w-full rounded-md border border-input bg-muted px-3 text-base tabular-nums text-foreground focus:border-ring sm:text-sm"
      />

      <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-3">
        <Checkbox
          checked={colors.blend}
          onCheckedChange={(checked) => setCustomColors({ ...colors, blend: checked === true })}
        />
        <span className="text-sm">
          Blend colors
          <span className="block text-xs text-muted-foreground">Fade from main to second</span>
        </span>
      </label>

      <Button
        type="button"
        variant="outline"
        className="mt-2 h-11 w-full"
        disabled={isJaydenColors(colors)}
        onClick={() => {
          setCustomColors(JAYDEN_COLORS);
          // This button is about to turn off, which would drop the focus.
          panelRef.current?.focus();
        }}
      >
        Reset to Jayden colors
      </Button>
    </section>
  );
}
