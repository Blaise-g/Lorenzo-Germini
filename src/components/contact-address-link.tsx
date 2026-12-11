import { RESUME_DATA } from "@/data/resume-data";
import { cn } from "@/lib/utils";

/* Shared by the `/contact` page (a server component) and the form (a client
   one). Kept out of the form's `"use client"` module: imported across that
   boundary, a plain string export arrives as a client reference, not a string. */

/** The uppercase label role, as the subscribe module sets it. */
export const contactMeta = "font-label text-xs uppercase tracking-[0.12em]";

/** The public address, as a link, wherever the page offers it. */
export function AddressLink({ className }: { className?: string }) {
  const address = RESUME_DATA.contact.email;
  return (
    <a
      href={`mailto:${address}`}
      className={cn(
        "decoration-border hover:decoration-accent underline underline-offset-4",
        className,
      )}
    >
      {address}
    </a>
  );
}
