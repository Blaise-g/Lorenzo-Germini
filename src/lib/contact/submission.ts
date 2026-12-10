/**
 * What a contact submission is, and the one validator both sides run: the
 * browser for inline errors before a request, the route for the decision that
 * counts. Imports nothing server-side, so the client form can share it.
 */

import { RESUME_DATA } from "@/data/resume-data";
import { LOOKS_LIKE_EMAIL } from "@/lib/contact/addresses";

export const CONTACT_LIMITS = {
  name: 100,
  /* RFC 5321's path limit, the longest address a mail server will accept. */
  email: 254,
  message: 5000,
} as const;

/** The honeypot's field name. Visually hidden and out of the tab order and the
 *  accessibility tree, so a person never fills it; a bot that fills every input
 *  does. Not `website`, `url` or `company`: browser autofill and password
 *  managers map those, and an autofilled trap would show a real visitor
 *  "Message sent" while dropping the message. No autofill heuristic maps this. */
export const HONEYPOT_FIELD = "extra_note";

export type ContactField = "name" | "email" | "message";
export type ContactFields = Record<ContactField, string>;
export type FieldErrors = Partial<Record<ContactField, string>>;

export type ParsedSubmission =
  | { kind: "honeypot" }
  | { kind: "invalid"; errors: FieldErrors }
  | { kind: "valid"; fields: ContactFields };

/* Control characters. In a name or address they are either a paste accident or
   a header-injection attempt, and neither belongs in a subject line; a message
   keeps its line breaks and tabs and loses the rest. */
const CONTROL_IN_LINE = /[\u0000-\u001f\u007f]/;
const CONTROL_IN_TEXT = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;

const { errors: copy } = RESUME_DATA.contactPage;

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Error for one field, or `undefined` when it is fine. Exported so the form can
 *  re-check a single field as it is corrected. */
export function fieldError(
  field: ContactField,
  raw: string,
): string | undefined {
  const value = raw.trim();

  if (field === "name") {
    if (!value) return copy.nameEmpty;
    if (value.length > CONTACT_LIMITS.name || CONTROL_IN_LINE.test(value)) {
      return copy.nameTooLong;
    }
    return undefined;
  }

  if (field === "email") {
    if (!value) return copy.emailEmpty;
    if (
      value.length > CONTACT_LIMITS.email ||
      CONTROL_IN_LINE.test(value) ||
      !LOOKS_LIKE_EMAIL.test(value)
    ) {
      return copy.emailInvalid;
    }
    return undefined;
  }

  if (!value) return copy.messageEmpty;
  if (value.length > CONTACT_LIMITS.message) return copy.messageTooLong;
  return undefined;
}

export function parseSubmission(
  input: Readonly<Record<string, unknown>>,
): ParsedSubmission {
  if (text(input[HONEYPOT_FIELD]).trim() !== "") return { kind: "honeypot" };

  const fields: ContactFields = {
    name: text(input.name),
    email: text(input.email),
    message: text(input.message),
  };

  const errors: FieldErrors = {};
  for (const field of ["name", "email", "message"] as const) {
    const error = fieldError(field, fields[field]);
    if (error) errors[field] = error;
  }
  if (Object.keys(errors).length > 0) return { kind: "invalid", errors };

  return {
    kind: "valid",
    fields: {
      name: fields.name.trim(),
      email: fields.email.trim(),
      /* Stray control characters in a message body are dropped rather than
         refused: they are invisible, and the visitor could not find them. */
      message: fields.message.trim().replace(CONTROL_IN_TEXT, ""),
    },
  };
}

/** Every outcome the route can report. The client renders each one; the no-JS
 *  path lands on `/contact#contact-<status>`, which CSS `:target` reveals. */
export type ContactStatus =
  | "sent"
  | "invalid"
  | "rate-limited"
  | "unavailable"
  | "failed";

export type ContactResponse = { status: ContactStatus; errors?: FieldErrors };

export const CONTACT_ANCHOR_PREFIX = "contact-";
