/*
THESIS: A complete technical CV should read as a trusted document, not a second
portfolio homepage.
OWN-WORLD: Warm paper, near-black ink, terracotta rules, serif identity, sans
prose, and mono metadata inherit the signed Warm Print system at tighter density.
STORY: Verify Lorenzo's scope, inspect role-level proof, then download or print.
FIRST VIEWPORT: Identity and freshness lead; document actions and full contact
sit immediately beneath, followed by a concise profile and chronological proof.
FORM: The signed single-column CV contract; compact blocks preserve ATS order
and collapse unchanged into A4 or Letter output.
*/

import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { BackToTop } from "@/components/back-to-top";
import { PrintCvButton } from "@/components/print-cv-button";
import { CV_DOCUMENT_INSET } from "@/app/cv/inset";
import { RouteFrame } from "@/components/route-frame";
import { SectionAnchorRow } from "@/components/section-anchor-row";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { RESUME_DATA } from "@/data/resume-data";
import { BUILD_DATE_ISO, BUILD_MONTH_YEAR } from "@/lib/build-metadata";
import { markdownAlternate } from "@/lib/markdown-negotiation";
import { buildPersonStructuredData } from "@/lib/person-structured-data";
import { cn, displayUrl } from "@/lib/utils";

const cvUrl = new URL("/cv", RESUME_DATA.personalWebsiteUrl).href;
const cvDescription = `CV of ${RESUME_DATA.name}, AI product engineer: LLM agents in production, evals and tracing, full-stack shipping. Experience, projects, education and skills.`;

export const metadata: Metadata = {
  title: { absolute: "Lorenzo-Germini-CV" },
  description: cvDescription,
  alternates: { canonical: cvUrl, ...markdownAlternate("/cv") },
  openGraph: {
    type: "profile",
    url: cvUrl,
    title: `${RESUME_DATA.name} — CV`,
    description: cvDescription,
  },
  twitter: {
    card: "summary_large_image",
    title: `${RESUME_DATA.name} — CV`,
    description: cvDescription,
    creator: RESUME_DATA.contact.xHandle,
  },
};

/* The anchor row's destinations, in document order. Each `id` is the one
   `CvSection` already puts on its heading, so the row cannot drift out of sync
   with the sections it indexes without a missing-anchor test failing. */
const CV_SECTIONS = [
  { id: "cv-profile", label: "Profile" },
  { id: "cv-experience", label: "Experience" },
  { id: "cv-projects", label: "Projects" },
  { id: "cv-education", label: "Education" },
  { id: "cv-skills", label: "Skills" },
] as const;

export default function CvPage() {
  return (
    <RouteFrame measure={CV_DOCUMENT_INSET}>
      <div className="cv-route min-h-screen">
        <CvStructuredData />

        <article
          data-cv-document
          /* `pt-12` at every width: the `pt-20` below `lg` was clearance for the
             fixed theme toggle, which now sits in the header below. */
          className={cn(
            CV_DOCUMENT_INSET,
            "pt-12 pb-24 print:max-w-none print:p-0",
          )}
        >
          {/* No rule under the masthead on either medium. On screen the section
            nav below carries its own; on paper the Profile heading's hairline
            starts 12px lower, and a 2px rule stacked on a 1px one read as two
            dividers for one boundary. */}
          <header className="cv-header pb-4 print:pb-0">
            {/* No wrap on this row: the identity column shrinks around its text,
              so the toggle holds the document's top-right corner at every width
              — the corner the old justify-between column never reached, because
              the `about` paragraph's 672px max-content wrapped it under the
              identity block. Still in flow per ADR-0003; `/cv`'s toggle just
              lives in the masthead row like `/` and `/writing`'s do. */}
            <div className="flex items-start justify-between gap-x-6">
              <div>
                <p className="text-accent font-label text-xs font-semibold tracking-[0.16em] uppercase print:tracking-[0.08em]">
                  Curriculum vitae
                </p>
                <h1 className="font-display mt-2 text-4xl leading-none font-semibold tracking-tight sm:text-5xl print:mt-1 print:text-[28px] print:tracking-normal">
                  {RESUME_DATA.name}
                </h1>
                <p className="text-body mt-2 max-w-2xl text-base leading-relaxed text-pretty print:mt-1 print:text-[12px]">
                  {RESUME_DATA.about}
                </p>
                <p className="text-faint mt-2 font-mono text-xs tabular-nums print:mt-1">
                  Updated {BUILD_MONTH_YEAR}
                </p>
              </div>
              <div className="print:hidden">
                <ThemeToggle />
              </div>
            </div>

            <div className="font-label mt-5 flex flex-wrap items-center gap-3 text-xs print:hidden">
              <Button
                asChild
                size="lg"
                className="touch-target font-label rounded-none text-xs font-semibold"
              >
                <a
                  href="/lorenzo-germini-cv.pdf"
                  download="lorenzo-germini-cv.pdf"
                >
                  Download CV (PDF)
                </a>
              </Button>
              <PrintCvButton />
              <Link
                href="/"
                className="text-accent touch-target decoration-border px-2 py-2 underline underline-offset-4"
              >
                Back home
              </Link>
            </div>

            {/* Print-only, and the division of labour is what makes that safe:
              `SiteFooter`'s inner div is `print:hidden` and already carries the
              email and every social link on screen, so this row was the same
              contact surface twice over — while on paper, where the footer is
              gone, it is the only one. Deleting it outright would ship a PDF a
              reader cannot reply to. The socials are not here (GH-113): the
              footer carries them on screen, and on paper the site link is the
              hop to them. Location stays because a hiring reader filters on it.
              No `.touch-target` on these links, and that is the alignment fix
              rather than a tidy-up. The class is `inline-flex` with a 24px
              `min-height`, so under this row's `stretch` the links centred their
              text in a box taller than the bare `<span>`'s and the location sat
              4px above them — measured, in the shipped PDF. On a row that never
              renders on screen the 44px hit overlay it exists for is unreachable
              anyway, so the box was pure cost. `items-baseline` is belt and
              braces: with the class gone the row already aligns, and this keeps
              it aligned if an item ever arrives carrying its own box. */}
            <address className="text-faint hidden flex-wrap items-baseline gap-x-4 font-mono text-xs not-italic print:mt-2 print:flex print:gap-y-1 print:text-[9pt]">
              <a href={`mailto:${RESUME_DATA.contact.email}`}>
                {RESUME_DATA.contact.email}
              </a>
              <span>{RESUME_DATA.location}</span>
              <a href={RESUME_DATA.personalWebsiteUrl}>
                {displayUrl(RESUME_DATA.personalWebsiteUrl)}
              </a>
            </address>
          </header>

          {/* The route out, and the only one. This document is 4,430px tall at 375
            across six sections, and carried no `<nav>` at all — landmark
            navigation offered `main` and `contentinfo` and nothing else. Same
            pattern as the homepage's anchor row rather than a second treatment:
            `/cv` already runs a third masthead against the site's two. No
            `lg:hidden` here — `/cv` has no sticky rail to hand over to. */}
          <SectionAnchorRow destinations={CV_SECTIONS} className="mt-4" />

          {/* These gaps are set by the page break, not by taste, and they are
              squeezed from both sides. Tighten them and page one fills to 98-99%
              and splits the Projects section across the break; loosen the
              document above them and page two empties below the one-third floor
              `print-cv.spec.ts` enforces. Both failures have happened.
              GH-113 hit the second: dropping `.touch-target` from the address
              row above took ~8px out of the masthead, which pulled a block onto
              page one and left a 25% stub — hence `space-y-7` where this was
              `space-y-6`. A4 now fills 85% and 38%, Letter 90% and 41%, measured
              off the shipped PDF (`pdftotext -bbox`, deepest text `yMax` over
              page height). Re-measure that way, not in the browser. */}
          <div className="mt-7 space-y-8 print:mt-6 print:space-y-7">
            <CvSection id="cv-profile" title="Profile">
              <div className="text-body max-w-[74ch] space-y-3 text-sm leading-relaxed print:max-w-none print:space-y-1 print:text-[9pt] print:leading-[1.3]">
                {RESUME_DATA.summary.split("\n\n").map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            </CvSection>

            <CvSection id="cv-experience" title="Experience">
              <div className="space-y-5 print:space-y-3">
                {RESUME_DATA.work.map((work) => (
                  <article
                    key={`${work.company}-${work.start}`}
                    className="cv-entry print-keep-together"
                  >
                    <div className="cv-entry-heading flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <h3 className="font-display text-lg leading-tight font-semibold print:text-[11pt]">
                        {work.title}
                      </h3>
                      {work.link ? (
                        <a
                          className="text-accent touch-target font-mono text-xs font-semibold print:static print:text-[9pt] print:after:hidden"
                          href={work.link}
                        >
                          {work.company}
                        </a>
                      ) : (
                        <span className="text-accent font-mono text-xs font-semibold print:text-[9pt]">
                          {work.company}
                        </span>
                      )}
                      {/* One span, so the location wraps with its dates instead
                          of dropping to a line of its own under a long title. */}
                      <span className="text-faint font-mono text-xs tabular-nums print:text-[9pt]">
                        {[`${work.start} – ${work.end}`, ...work.badges].join(
                          " · ",
                        )}
                      </span>
                    </div>
                    <ul className="text-body mt-2 max-w-[74ch] space-y-1 text-sm leading-relaxed print:mt-1 print:max-w-none print:space-y-0 print:text-[9pt] print:leading-[1.25]">
                      {(typeof work.description === "string"
                        ? [work.description]
                        : work.description
                      ).map((description) => (
                        <li
                          key={description}
                          /* Unpositioned on paper. Chromium paints positioned boxes in
                             a later pass, and the PDF text stream follows paint
                             order: with `relative` bullets and `.touch-target`
                             company links, every role heading came out first, the
                             linked companies and the bullets after them, so a
                             parser reading the stream saw titles without
                             employers. In print the marker hangs in the padding
                             by a negative margin instead. */
                          className="relative pl-4 before:absolute before:left-0 before:content-['•'] print:static print:before:static print:before:-ml-4 print:before:inline-block print:before:w-4"
                        >
                          {description}
                        </li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
            </CvSection>

            <CvSection id="cv-projects" title="Projects">
              <div className="space-y-4 print:space-y-3">
                {RESUME_DATA.projects.map((project) => (
                  <article
                    key={project.title}
                    className="cv-entry print-keep-together"
                  >
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <h3 className="font-display text-lg leading-tight font-semibold print:text-[11pt]">
                        {project.link ? (
                          <a
                            className="touch-target print:static print:after:hidden"
                            href={project.link.href}
                          >
                            {project.title}
                          </a>
                        ) : (
                          project.title
                        )}
                      </h3>
                      <p className="text-faint font-mono text-xs print:text-[9pt]">
                        {project.techStack.join(" · ")}
                      </p>
                    </div>
                    <p className="text-body mt-1 max-w-[74ch] text-sm leading-relaxed print:max-w-none print:text-[9pt] print:leading-[1.25]">
                      {project.description}
                    </p>
                  </article>
                ))}
              </div>
            </CvSection>

            <CvSection id="cv-education" title="Education">
              <div className="space-y-4 print:space-y-3">
                {RESUME_DATA.education.map((education) => (
                  <article
                    key={education.school}
                    className="cv-entry print-keep-together"
                  >
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <h3 className="font-display text-base font-semibold print:text-[10pt]">
                        {education.degree}
                      </h3>
                      <span className="text-accent font-mono text-xs font-semibold print:text-[9pt]">
                        {education.school}
                      </span>
                      <span className="text-faint font-mono text-xs tabular-nums print:text-[9pt]">
                        {education.start} – {education.end}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            </CvSection>

            <CvSection id="cv-skills" title="Skills">
              <div className="text-body space-y-1 font-mono text-xs leading-relaxed print:text-[9pt]">
                {RESUME_DATA.skillGroups.map((group) => (
                  <p key={group.name}>
                    <span className="text-ink font-semibold">
                      {group.name}:
                    </span>{" "}
                    {group.skills.join(" · ")}
                  </p>
                ))}
              </div>
            </CvSection>
          </div>
        </article>

        <BackToTop />
      </div>
    </RouteFrame>
  );
}

function CvSection({
  children,
  id,
  title,
}: {
  children: ReactNode;
  id: string;
  title: string;
}) {
  return (
    <section aria-labelledby={id}>
      <div className="mb-3 flex items-center gap-4 print:mb-1">
        <h2
          id={id}
          /* The anchor row targets this heading, so the offset belongs here. */
          className="text-accent font-label shrink-0 scroll-mt-8 text-[15px] font-semibold tracking-[0.18em] uppercase print:scroll-mt-0 print:text-[9pt] print:tracking-[0.08em]"
        >
          {title}
        </h2>
        <div className="bg-border h-px flex-1" />
      </div>
      {children}
    </section>
  );
}

function CvStructuredData() {
  const structuredData = {
    ...buildPersonStructuredData(cvUrl),
    dateModified: BUILD_DATE_ISO,
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
    />
  );
}
