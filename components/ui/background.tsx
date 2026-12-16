"use client";

import React, { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import Image from "next/image";

// The splash plate used to sit, blurred and at low opacity, behind every
// content page. That read as wallpaper, and it was inconsistent (home and
// articles painted over it). It now appears only where a full-bleed backdrop
// is the design: the Forge and the sign-in pages (the asset is literally
// "lor-login-splash"), plus the Custom theme, whose whole look is the tinted
// plate; its colours are the --custom-* tokens in globals.css. Everywhere else the page is the plain `bg-background` surface.
const SPLASH_PREFIXES = ["/forge", "/sign-in", "/sign-up", "/forgot-password"];

const Background: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const pathname = usePathname();
  const { theme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  // Only run on client to avoid hydration mismatch
  useEffect(() => {
    setMounted(true);
  }, []);

  // Use a safe default for server-side rendering and initial load
  const currentTheme = mounted ? (theme === 'system' ? resolvedTheme : theme) : 'light';
  const isLightTheme = currentTheme === 'light';
  const isCustomTheme = currentTheme === 'custom';

  const showSplash = isCustomTheme || SPLASH_PREFIXES.some(prefix => pathname.startsWith(prefix));

  // Most pages render the app nav in the top 56px, so the hero starts at
  // top-14 to sit below it. The public /join pages have no nav, so that
  // offset leaves an empty dark band at the top — let the hero go full-bleed
  // there instead.
  const heroTop = pathname.startsWith("/join") ? "top-0" : "top-14";

  if (!showSplash) {
    return (
      <div className="min-h-screen w-full bg-background">
        {children}
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full relative">
      {/* Different background styling based on theme */}
      <div className="fixed inset-0 overflow-hidden">
        {/* Base background color */}
        <div className={`absolute inset-0 bg-background`}></div>

      {/* Hero image container */}
      <div className={`fixed inset-x-0 ${heroTop} bottom-0 overflow-hidden`}>
        {/* Base background color */}
        <div className="absolute inset-0 bg-background" />

        {/* Theme-dependent image + overlays. next-themes only resolves the theme
            on the client, so we hold these hidden until mounted — otherwise a
            dark-mode user gets a one-frame flash of the light-mode treatment on
            first paint (most visible on the Forge's large background area). The
            dark bg-background above paints immediately; this fades in over it. */}
        <div className={`absolute inset-0 transition-opacity duration-500 ${mounted ? 'opacity-100' : 'opacity-0'}`}>
          {/* Hero image */}
          <Image
            src="/lor-login-splash.webp"
            alt=""
            fill
            sizes="100vw"
            className={`object-cover object-top ${isLightTheme ? 'opacity-10' : isCustomTheme ? 'opacity-40' : 'opacity-75'}`}
            style={{
              filter: isLightTheme
                ? 'brightness(1.8) contrast(0.7) saturate(0.3) blur(1.5px)'
                : isCustomTheme
                ? 'var(--custom-plate-filter)'
                : 'brightness(1.05) contrast(0.95)'
            }}
            priority
          />

          {/* Overlay for readability */}
          <div
            className={`absolute inset-0 ${isLightTheme ? 'bg-white/50 mix-blend-overlay' : !isCustomTheme ? 'bg-black/40' : ''}`}
            style={isCustomTheme ? { background: 'var(--custom-glow)' } : undefined}
          ></div>

          {/* Top vignette (darkens the bright top edge in the Custom theme) */}
          {isCustomTheme && (
            <div className="absolute inset-0" style={{ background: 'linear-gradient(to bottom, hsl(var(--background)) 0%, hsl(var(--background) / 0.7) 15%, transparent 45%)' }}></div>
          )}

          {/* Bottom vignette */}
          <div className={`absolute inset-0 bg-gradient-to-t ${isCustomTheme ? 'from-[hsl(var(--custom-floor)/0.6)]' : 'from-gray-300/10 dark:from-black/40'} via-transparent to-transparent`}></div>

          {/* Bottom gradient */}
          <div className={`absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t ${isCustomTheme ? 'from-[hsl(var(--custom-floor)/0.5)]' : 'from-gray-200/10 dark:from-black/30'} via-transparent to-transparent`}></div>

          {/* Depth gradient */}
          <div style={{
              position: 'absolute',
              top: '0px',
              right: '0px',
              bottom: '0px',
              left: '0px',
              backgroundImage: isLightTheme
                ? 'linear-gradient(to top, rgba(0, 0, 0, 0.08) 0%, rgba(0, 0, 0, 0.03) 35%, transparent 65%)'
                : isCustomTheme
                ? 'var(--custom-depth)'
                : 'linear-gradient(to top, rgba(0, 0, 0, 0.35) 0%, rgba(0, 0, 0, 0.15) 40%, transparent 80%)',
              pointerEvents: 'none',
            }}></div>
        </div>
      </div>
      </div>

      <div className="relative z-10">{children}</div>
    </div>
  );
};

export default Background;
