"use client";

// The contact form. A real `POST /api/contact` form, so it works with JavaScript
// off: the route answers a plain post with a 303 to `/contact#contact-<status>`
// and the page shows the matching note through `:target`. Once hydrated, the
// submit handler takes over — `novalidate` goes on, the shared validator runs
// in the browser, and the request goes as JSON so the result renders in place.
//
// Errors are checked on submit, then re-checked per field as it is corrected:
// nothing is flagged while a visitor is still typing a first attempt.

import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";

import { AddressLink, contactMeta } from "@/components/contact-address-link";
import { RESUME_DATA } from "@/data/resume-data";
import {
  CONTACT_LIMITS,
  fieldError,
  HONEYPOT_FIELD,
  parseSubmission,
  type ContactField,
  type ContactResponse,
  type ContactStatus,
  type FieldErrors,
} from "@/lib/contact/submission";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";

const copy = RESUME_DATA.contactPage;

/* The subscribe module's field, so the site has one input style: a 2px rule
   under 16px text, accent when focused or in error. `text-base` everywhere —
   16px is the iOS zoom floor, and no breakpoint shrinks it. */
function fieldClass(invalid: boolean) {
  return cn(
    "placeholder:text-faint mt-2 block min-h-11 w-full border-b-2 bg-transparent px-1 py-2 text-base transition-colors duration-150 ease-out focus-visible:outline-none",
    invalid ? "border-accent" : "border-border focus-visible:border-accent",
  );
}

type Failure = Exclude<ContactStatus, "sent">;

export function ContactForm() {
  const id = useId();
  const hydrated = useHydrated();
  const sentHeadingRef = useRef<HTMLHeadingElement>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<Failure | null>(null);
  const [phase, setPhase] = useState<"idle" | "sending" | "sent">("idle");

  const fieldId = (field: ContactField) => `${id}-${field}`;
  const errorId = (field: ContactField) => `${id}-${field}-error`;

  function focusFirstInvalid(next: FieldErrors) {
    const first = (["name", "email", "message"] as const).find(
      (field) => next[field],
    );
    if (first) document.getElementById(fieldId(first))?.focus();
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (phase === "sending") return;

    const form = event.currentTarget;
    const input = Object.fromEntries(new FormData(form)) as Record<
      string,
      string
    >;
    const parsed = parseSubmission(input);
    if (parsed.kind === "invalid") {
      setErrors(parsed.errors);
      setFailure(null);
      focusFirstInvalid(parsed.errors);
      return;
    }

    setErrors({});
    setFailure(null);
    setPhase("sending");

    let result: ContactResponse;
    try {
      const response = await fetch(form.action, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
      });
      result = (await response.json()) as ContactResponse;
    } catch {
      result = { status: "failed" };
    }

    if (result.status === "sent") {
      form.reset();
      setPhase("sent");
      /* After the panel mounts: focus carries a screen reader to the outcome
         instead of leaving it on a button that no longer exists. */
      requestAnimationFrame(() => sentHeadingRef.current?.focus());
      return;
    }

    setPhase("idle");
    if (result.status === "invalid" && result.errors) {
      setErrors(result.errors);
      focusFirstInvalid(result.errors);
      return;
    }
    setFailure(result.status);
  }

  function recheck(field: ContactField, value: string) {
    if (!errors[field]) return;
    setErrors((current) => ({ ...current, [field]: fieldError(field, value) }));
  }

  if (phase === "sent") {
    return (
      <div role="status" className="border-accent border-l-2 pl-4">
        <h2
          ref={sentHeadingRef}
          tabIndex={-1}
          className="font-display text-2xl leading-snug focus-visible:outline-none"
        >
          {copy.sent.heading}
        </h2>
        <p className="text-body mt-2 text-base leading-relaxed text-pretty">
          {copy.sent.body}
        </p>
        <button
          type="button"
          onClick={() => {
            setPhase("idle");
            requestAnimationFrame(() =>
              document.getElementById(fieldId("name"))?.focus(),
            );
          }}
          className={cn(
            contactMeta,
            "text-accent border-accent touch-target mt-5 border-b pb-0.5 hover:opacity-70",
          )}
        >
          {copy.sent.again}
        </button>
      </div>
    );
  }

  const sending = phase === "sending";

  return (
    <form
      action="/api/contact"
      method="post"
      noValidate={hydrated}
      onSubmit={onSubmit}
      aria-busy={sending || undefined}
      className="space-y-7"
    >
      <Field
        label={copy.labels.name}
        id={fieldId("name")}
        error={errors.name}
        errorId={errorId("name")}
      >
        <input
          id={fieldId("name")}
          name="name"
          type="text"
          required
          maxLength={CONTACT_LIMITS.name}
          autoComplete="name"
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? errorId("name") : undefined}
          onChange={(e) => recheck("name", e.target.value)}
          className={fieldClass(Boolean(errors.name))}
        />
      </Field>

      <Field
        label={copy.labels.email}
        id={fieldId("email")}
        error={errors.email}
        errorId={errorId("email")}
      >
        <input
          id={fieldId("email")}
          name="email"
          type="email"
          required
          maxLength={CONTACT_LIMITS.email}
          inputMode="email"
          autoComplete="email"
          spellCheck={false}
          placeholder={copy.emailPlaceholder}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={errors.email ? errorId("email") : undefined}
          onChange={(e) => recheck("email", e.target.value)}
          className={fieldClass(Boolean(errors.email))}
        />
      </Field>

      <Field
        label={copy.labels.message}
        id={fieldId("message")}
        error={errors.message}
        errorId={errorId("message")}
        hint={copy.messageHint}
        hintId={`${id}-message-hint`}
      >
        <textarea
          id={fieldId("message")}
          name="message"
          required
          rows={7}
          maxLength={CONTACT_LIMITS.message}
          aria-invalid={errors.message ? true : undefined}
          aria-describedby={
            errors.message
              ? `${errorId("message")} ${id}-message-hint`
              : `${id}-message-hint`
          }
          onChange={(e) => recheck("message", e.target.value)}
          onKeyDown={(e) => {
            /* Enter belongs to the textarea; the modifier chord sends. */
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          className={cn(fieldClass(Boolean(errors.message)), "resize-y")}
        />
      </Field>

      {/* The honeypot. Hidden from sight, from the tab order and from assistive
          technology, so only something filling every input in the markup fills
          it. The route answers a filled one with the same success a person
          gets, and sends nothing. */}
      <div aria-hidden="true" className="sr-only">
        <label htmlFor={`${id}-${HONEYPOT_FIELD}`}>
          Leave this field empty
        </label>
        <input
          id={`${id}-${HONEYPOT_FIELD}`}
          name={HONEYPOT_FIELD}
          type="text"
          tabIndex={-1}
          autoComplete="off"
          defaultValue=""
          className="sr-only"
          data-1p-ignore
          data-lpignore="true"
        />
      </div>

      {failure ? (
        <p
          role="alert"
          className="text-body border-accent border-l-2 pl-3 text-sm leading-relaxed text-pretty"
        >
          {copy.failures[failure === "rate-limited" ? "rateLimited" : failure]}{" "}
          <AddressLink />.
        </p>
      ) : null}

      {/* The subscribe module's primary control: the one solid accent fill the
          system allows per surface. Disabled while a request is in flight, so a
          second press cannot send twice, and saying so in its label. */}
      <button
        type="submit"
        disabled={sending}
        className={cn(
          contactMeta,
          "primary-control transition-refined press bg-accent text-accent-foreground focus-visible:outline-accent min-h-11 rounded-sm px-5 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-progress disabled:opacity-70",
        )}
      >
        {sending ? copy.submitting : copy.submit}
      </button>
    </form>
  );
}

function Field({
  label,
  id,
  error,
  errorId,
  hint,
  hintId,
  children,
}: {
  label: string;
  id: string;
  error?: string;
  errorId: string;
  hint?: string;
  hintId?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className={cn("text-faint block", contactMeta)}>
        {label}
      </label>
      {children}
      {error ? (
        <p
          id={errorId}
          className="text-body mt-2 font-mono text-xs transition-[opacity,translate] duration-200 ease-out starting:-translate-y-1 starting:opacity-0 motion-reduce:starting:translate-y-0"
        >
          {error}
        </p>
      ) : null}
      {hint ? (
        <p id={hintId} className="text-faint mt-2 text-[13px] leading-relaxed">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
