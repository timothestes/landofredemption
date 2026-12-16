import { useSyncExternalStore } from "react";
import {
  CUSTOM_THEME_KEY,
  CUSTOM_THEME_STYLE_ID,
  JAYDEN_COLORS,
  customThemeCss,
  parseCustomColors,
  type CustomColors,
} from "./customTheme";

/**
 * The visitor's Custom theme colours, kept in localStorage like the theme choice
 * itself, and whether the panel that edits them is open. One module-level copy:
 * the nav renders two theme menus, and the panel lives in the root layout.
 */
let colors: CustomColors = JAYDEN_COLORS;
let panelOpen = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function update(next: CustomColors) {
  colors = next;
  const css = customThemeCss(next);
  let style = document.getElementById(CUSTOM_THEME_STYLE_ID);
  if (!css) {
    style?.remove();
  } else {
    if (!style) {
      style = document.createElement("style");
      style.id = CUSTOM_THEME_STYLE_ID;
      document.head.appendChild(style);
    }
    if (style.textContent !== css) style.textContent = css;
  }
  listeners.forEach((listener) => listener());
}

function save() {
  try {
    // The stylesheet rides along for CUSTOM_THEME_SCRIPT to use before first paint.
    localStorage.setItem(CUSTOM_THEME_KEY, JSON.stringify({ ...colors, css: customThemeCss(colors) }));
  } catch {
    // Storage blocked: the colours still hold until the page is closed.
  }
}

export function setCustomColors(next: CustomColors) {
  update(next);
  save();
}

/** Load the saved colours, then follow changes made in other tabs. */
export function startCustomColors(): () => void {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(CUSTOM_THEME_KEY);
  } catch {
    // Storage blocked: stay on the starting colours.
  }
  if (raw) {
    update(parseCustomColors(raw));
    // Refreshes the saved stylesheet when a deploy changed the colour math. Only
    // on load: two tabs on different deploys would otherwise rewrite each other.
    save();
  }
  const onStorage = (e: StorageEvent) => {
    if (e.key === CUSTOM_THEME_KEY) update(parseCustomColors(e.newValue));
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

export function setCustomPanelOpen(open: boolean) {
  panelOpen = open;
  listeners.forEach((listener) => listener());
}

export function useCustomColors(): CustomColors {
  return useSyncExternalStore(subscribe, () => colors, () => JAYDEN_COLORS);
}

export function useCustomPanelOpen(): boolean {
  return useSyncExternalStore(subscribe, () => panelOpen, () => false);
}
