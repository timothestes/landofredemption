# Custom theme (replaces Jayden)

**Ask (Tim, 2026-12-16):** turn Jayden mode into "Custom": it starts on the Jayden colors, and people can pick their own and have them theme the whole site, including the page background, the home picture and the small spots. Blending the two colors is optional.

## What people get
- **Custom** takes Jayden's place in the theme menu. Choosing it opens a small panel (a bottom sheet on phones) with two colors, Main and Second, a "Blend colors" checkbox, and "Reset to Jayden colors". "Change colors" in the menu reopens it.
- The page changes as you pick. There is no overlay, so you can keep browsing with the panel open.
- Anyone already on Jayden is moved to Custom and sees the same site.

## Approaches
- **Two colors, everything else worked out from them (picked).** Keeps the two-tone look and keeps text readable.
- One color: simpler, but loses the two-tone look that makes Jayden work.
- Every token editable: easy to end up with an unreadable site.

## Decisions
- **Dark only.** A light version needs its own backgrounds and text colors.
- **Saved in the browser** (`localStorage`, key `custom-theme`), like the theme choice. It does not follow someone between devices.
- **The Jayden look is hand-tuned CSS**, the `.custom` block in `app/globals.css`. Any other pick overrides that block with CSS from `lib/theme/customTheme.ts`. A token added to one must be added to the other; a test checks.
- **No flash on load.** The override stylesheet is saved next to the colors, and an inline script in `app/layout.tsx` applies it before first paint. The same script renames a saved `jayden` theme to `custom`.
- **Readability beats the exact pick.** Main is lightened until it stands out 4:1 from panels, links to 5.5:1, and button text is white or near-black, whichever reads. The glow is darkened until body text reads on it. Tested over 768 picks, each as main and as second.
- **Blend on:** the glow and the picture run from main to second directly, not around the color wheel, so blue and gold don't make green. **Blend off:** both use main alone; second still colors links, tabs and highlights.
- **Home picture:** `hero-art-gray.webp`, tinted in the browser with a multiply layer. The Jayden colors keep their own file. Main holds past the face, because halfway between opposite colors is gray.
- **What keeps its color:** brigades, formats, Reserve and Maybeboard purple, filter chips, success/warning/error, the red R, and the play and goldfish tables.
