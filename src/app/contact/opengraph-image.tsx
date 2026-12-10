/* `/contact` declares its own `openGraph` object, which replaces the root's
   wholesale, so it needs its own card file like `/writing` (GH-102). */

import { ImageResponse } from "next/og";

import { OgRuleCard } from "@/components/og-rule-card";
import { OG_CONTACT_TEXT } from "@/lib/og-card-text";
import { ogFonts } from "@/lib/og-fonts";

export const alt = `${OG_CONTACT_TEXT.name} — ${OG_CONTACT_TEXT.eyebrow}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function ContactOpenGraphImage() {
  return new ImageResponse(
    <OgRuleCard
      eyebrow={OG_CONTACT_TEXT.eyebrow}
      headline={OG_CONTACT_TEXT.name}
      meta={OG_CONTACT_TEXT.meta}
      standfirst={OG_CONTACT_TEXT.standfirst}
    />,
    { ...size, fonts: ogFonts("upright") },
  );
}
