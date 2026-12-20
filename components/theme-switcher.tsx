"use client";

import { Button } from "../components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu";
import { Laptop, Moon, Palette, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";
import { setCustomPanelOpen, useCustomPanelOpen } from "../lib/theme/customThemeStore";

const ThemeSwitcher = () => {
  const [mounted, setMounted] = useState(false);
  const { theme, setTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const panelShown = useCustomPanelOpen() && theme === "custom";
  // The colour panel opens once the menu has closed: until then the menu holds
  // the focus, and the panel needs it for Escape to work.
  const panelNext = useRef(false);

  // useEffect only runs on the client, so now we can safely show the UI
  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return null;
  }

  const ICON_SIZE = 16;

  const openPanel = () => {
    panelNext.current = true;
  };

  return (
    <DropdownMenu
      open={menuOpen}
      onOpenChange={(open) => {
        // While the colour panel is up, the icon closes it instead of opening the menu over it.
        if (open && panelShown) setCustomPanelOpen(false);
        else setMenuOpen(open);
      }}
    >
      <DropdownMenuTrigger asChild>
        <Button
          aria-label="Change theme"
          variant="outline"
          size={"sm"}
          className="bg-card border border-border shadow-sm rounded-full h-8 w-8 p-0 flex items-center justify-center [.custom_&]:border-primary/30"
        >
          {theme === "light" ? (
            <Sun
              key="light"
              size={ICON_SIZE}
              className={"text-amber-500"}
            />
          ) : theme === "dark" ? (
            <Moon
              key="dark"
              size={ICON_SIZE}
              className={"text-indigo-400"}
            />
          ) : theme === "custom" ? (
            <Palette
              key="custom"
              size={ICON_SIZE}
              className={"text-primary"}
            />
          ) : (
            <Laptop
              key="system"
              size={ICON_SIZE}
              className={"text-muted-foreground"}
            />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className="w-content"
        align="start"
        onCloseAutoFocus={(e) => {
          if (!panelNext.current) return;
          panelNext.current = false;
          e.preventDefault();
          setCustomPanelOpen(true);
        }}
      >
        <DropdownMenuRadioGroup
          value={theme}
          onValueChange={(e) => setTheme(e)}
        >
          <DropdownMenuRadioItem className="flex gap-2" value="light">
            <Sun size={ICON_SIZE} className="text-muted-foreground" />{" "}
            <span>Light</span>
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem className="flex gap-2" value="dark">
            <Moon size={ICON_SIZE} className="text-muted-foreground" />{" "}
            <span>Dark</span>
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem className="flex gap-2" value="custom" onSelect={openPanel}>
            <Palette size={ICON_SIZE} className="text-muted-foreground" />{" "}
            <span>Custom</span>
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem className="flex gap-2" value="system">
            <Laptop size={ICON_SIZE} className="text-muted-foreground" />{" "}
            <span>System</span>
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        {theme === "custom" && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="pl-8" onSelect={openPanel}>
              Change colors
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export { ThemeSwitcher };
