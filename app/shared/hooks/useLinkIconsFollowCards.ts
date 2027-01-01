import { useCallback, useLayoutEffect, useRef } from 'react';
import type Konva from 'konva';

/**
 * Keeps each link icon on its card while the card moves.
 *
 * The icons are buttons over the canvas, placed by React where the table says
 * the card lies. A card that is dragged, gliding, or waiting for the server
 * after a drop is somewhere else for the moment. So on every frame of that,
 * each icon is shifted by as much as its card is away from its place.
 *
 * Each icon needs `data-link-id`, the id of its attached card, and must be
 * inside the element that gets `iconsRef`. Call `carry` with the card that is
 * picked up: cards that come along with it are hidden behind a picture
 * meanwhile, so their icons go by that card.
 */
export function useLinkIconsFollowCards(
  cardNodes: { readonly current: Map<string, Konva.Group> },
  placeOf: (cardId: string) => { x: number; y: number } | undefined,
  dragging: boolean,
) {
  const iconsRef = useRef<HTMLDivElement>(null);
  const carriedRef = useRef<{ node: Konva.Node; from: { x: number; y: number } } | null>(null);
  const frameRef = useRef<number | null>(null);
  const latest = useRef({ placeOf, dragging });
  latest.current = { placeOf, dragging };

  const follow = useCallback(() => {
    frameRef.current = null;
    let moving = latest.current.dragging;
    for (const icon of iconsRef.current?.querySelectorAll<HTMLElement>('[data-link-id]') ?? []) {
      const id = icon.dataset.linkId!;
      const place = latest.current.placeOf(id);
      let node: Konva.Node | undefined = cardNodes.current.get(id);
      let from = place && node?.getLayer()?.getAbsoluteTransform().point(place);
      if (node && !node.visible() && carriedRef.current) ({ node, from } = carriedRef.current);

      // A dropped card is gone from the canvas until the server answers.
      const gone = !node?.getStage() || !from;
      icon.style.visibility = gone ? 'hidden' : '';
      if (gone) continue;
      const at = node!.getAbsolutePosition();
      const dx = at.x - from!.x;
      const dy = at.y - from!.y;
      const away = Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5;
      // `translate`, because the icon's own classes use `transform`.
      icon.style.translate = away ? `${dx}px ${dy}px` : '';
      if (away) moving = true;
    }
    if (moving) frameRef.current = requestAnimationFrame(follow);
  }, [cardNodes]);

  // Every render can move a card or its icon, so look right away, and once more
  // on the next frame for a glide that starts now. It stops by itself once all
  // are in place.
  useLayoutEffect(() => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    follow();
    if (frameRef.current === null) frameRef.current = requestAnimationFrame(follow);
  });
  useLayoutEffect(() => () => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
  }, []);

  const carry = useCallback((node: Konva.Node) => {
    carriedRef.current = { node, from: node.getAbsolutePosition() };
  }, []);

  return { iconsRef, carry };
}
