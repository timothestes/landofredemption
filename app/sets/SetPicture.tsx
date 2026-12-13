import Image from "next/image";
import type { CSSProperties } from "react";
import type { SetPicture as Picture } from "@/lib/cards/sets";
import { CARD_IMAGE_ASPECT_RATIO, getCardImageUrl } from "@/app/shared/utils/cardImageUrl";

/** A set's picture in a 64px square. Decorative: the set's name sits beside it. */
export default function SetPicture({ picture }: { picture: Picture }) {
  if (picture.kind === "mask") {
    // The symbol is an alpha mask filled with the theme's text colour, so one
    // file reads in light and dark mode and can take the hover colour.
    const url = `url(${picture.src})`;
    const style: CSSProperties = {
      maskImage: url,
      WebkitMaskImage: url,
      maskSize: "contain",
      WebkitMaskSize: "contain",
      maskRepeat: "no-repeat",
      WebkitMaskRepeat: "no-repeat",
      maskPosition: "center",
      WebkitMaskPosition: "center",
    };
    return (
      <span
        aria-hidden
        className="block h-16 w-16 bg-foreground transition-colors group-hover:bg-primary"
        style={style}
      />
    );
  }

  if (picture.kind === "card") {
    return (
      <span className="flex h-16 w-16 items-center justify-center">
        <Image
          src={getCardImageUrl(picture.imgFile)}
          alt=""
          width={45}
          height={64}
          sizes="45px"
          className="h-16 w-auto rounded-sm"
          style={{ aspectRatio: CARD_IMAGE_ASPECT_RATIO }}
        />
      </span>
    );
  }

  return (
    <span className="relative block h-16 w-16">
      <Image src={picture.src} alt="" fill sizes="64px" className="object-contain" />
    </span>
  );
}
