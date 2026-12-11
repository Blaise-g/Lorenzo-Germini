/*
THESIS: A way to reach Lorenzo that works whether the visitor wants their own
mail client or a form, and says plainly that both reach the same inbox.
OWN-WORLD: Warm Print at the writing index's 46rem measure and masthead: serif
title, mono address, the subscribe module's field and its one accent control.
STORY: Read who answers and how, take the address, or write here instead.
FIRST VIEWPORT: The `<h1>`, the standfirst and the address.
FORM: Masthead rule, one reading column, address above a hairline, form below.

Its own route rather than a homepage section: spec §2.6 constraint 6 keeps the
homepage's one primary CTA on the writing and contact secondary, and the form's
submit is a solid accent control that would contest it.

No runtime data: the no-JS result arrives as a fragment, which the server never
sees, so the whole route prerenders.
*/

import type { Metadata } from "next";

import { AddressLink, contactMeta } from "@/components/contact-address-link";
import { ContactForm } from "@/components/contact-form";
import { RouteFrame } from "@/components/route-frame";
import { RouteMasthead } from "@/components/route-masthead";
import { RESUME_DATA } from "@/data/resume-data";
import { CONTACT_ANCHOR_PREFIX } from "@/lib/contact/submission";
import { cn } from "@/lib/utils";

/* The writing index's measure, so the two single-column routes share a left
   edge; its own constant per ADR-0002, because the measure is this shell's.
   Not exported: a page module may only export what Next reads from it. */
const CONTACT_MEASURE_INSET =
  "mx-auto max-w-[46rem] px-6 print:max-w-none print:px-0";

const contactUrl = new URL("/contact", RESUME_DATA.personalWebsiteUrl).href;
const contactSocialTitle = `Contact — ${RESUME_DATA.name}`;
const { contactPage } = RESUME_DATA;

export const metadata: Metadata = {
  title: "Contact",
  description: contactPage.metaDescription,
  alternates: { canonical: contactUrl },
  openGraph: {
    type: "website",
    url: contactUrl,
    title: contactSocialTitle,
    description: contactPage.metaDescription,
  },
  /* A `twitter` object of its own, or every `twitter:*` field here falls back
     to the homepage's (GH-102). */
  twitter: {
    card: "summary_large_image",
    title: contactSocialTitle,
    description: contactPage.metaDescription,
    creator: RESUME_DATA.contact.xHandle,
  },
};

/* What a browser without JavaScript sees after posting: `:target` reveals the
   note the route's 303 pointed at. Hidden otherwise, including from assistive
   technology. */
const NO_SCRIPT_NOTES = [
  { status: "sent", text: contactPage.noScriptNotes.sent, address: false },
  {
    status: "invalid",
    text: contactPage.noScriptNotes.invalid,
    address: false,
  },
  {
    status: "rate-limited",
    text: contactPage.failures.rateLimited,
    address: true,
  },
  {
    status: "unavailable",
    text: contactPage.failures.unavailable,
    address: true,
  },
  { status: "failed", text: contactPage.failures.failed, address: true },
] as const;

export default function ContactPage() {
  return (
    <RouteFrame measure={CONTACT_MEASURE_INSET}>
      <div className="min-h-screen">
        <RouteMasthead inset={CONTACT_MEASURE_INSET} />

        <div className={cn(CONTACT_MEASURE_INSET, "pb-24")}>
          <div className="max-w-[34rem] pt-12">
            <h1 className="font-display animate-fade-in-up text-4xl leading-[1.1] font-medium tracking-tight">
              Contact
            </h1>
            <p className="text-body animate-fade-in-up mt-4 text-base leading-relaxed text-pretty">
              {contactPage.standfirst}
            </p>

            <section
              aria-labelledby="contact-address-heading"
              className="mt-10"
            >
              <h2
                id="contact-address-heading"
                className={cn("text-faint", contactMeta)}
              >
                {contactPage.addressLabel}
              </h2>
              <p className="mt-2">
                <AddressLink className="touch-target font-mono text-base break-all" />
              </p>
            </section>

            <section
              aria-labelledby="contact-form-heading"
              className="border-border mt-12 border-t pt-8 print:hidden"
            >
              <h2
                id="contact-form-heading"
                /* The subscribe module's heading role, not the label role: in
                   the label role it read as one more field label above Name. */
                className="font-display mb-7 text-2xl leading-snug"
              >
                {contactPage.formHeading}
              </h2>

              {NO_SCRIPT_NOTES.map((note) => (
                <p
                  key={note.status}
                  id={`${CONTACT_ANCHOR_PREFIX}${note.status}`}
                  className="text-body border-accent mb-7 hidden scroll-mt-8 border-l-2 pl-3 text-sm leading-relaxed text-pretty target:block"
                >
                  {note.text}
                  {note.address ? (
                    <>
                      {" "}
                      <AddressLink />.
                    </>
                  ) : null}
                </p>
              ))}

              <ContactForm />
            </section>
          </div>
        </div>
      </div>
    </RouteFrame>
  );
}
