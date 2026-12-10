/**
 * `POST /api/contact`: one submission of the contact form, sent as a plain-text
 * notification to the inbox with Reply-To set to the visitor.
 *
 * Two callers, one decision. The hydrated form posts JSON and reads a JSON
 * `ContactResponse`; a browser without JavaScript posts the form itself, and
 * gets a 303 back to `/contact#contact-<status>`, where CSS `:target` shows the
 * matching note. No query string, so the page stays prerendered.
 *
 * The order matters: the honeypot is answered before anything else, so a bot
 * learns nothing from the configuration or the rate limit, and the
 * configuration is checked last, so a missing key never turns into a crash.
 */

import {
  CONTACT_INBOX,
  FORM_SENDER,
  formConfig,
  type ContactEnv,
} from "@/lib/contact/addresses";
import type { Mailer } from "@/lib/contact/mailer";
import type { RateLimiter } from "@/lib/contact/rate-limit";
import {
  CONTACT_ANCHOR_PREFIX,
  parseSubmission,
  type ContactResponse,
  type ContactStatus,
} from "@/lib/contact/submission";

export type FormDeps = {
  env: ContactEnv;
  createMailer: (apiKey: string) => Mailer;
  /** Per client address. */
  perClient: RateLimiter;
  /** Across every client this instance serves: the brake on Resend's daily
   *  quota, which received and sent mail share. */
  overall: RateLimiter;
  now: () => number;
};

/* A message at the 5,000-character cap, in multibyte text, with the other
   fields, URL-encoded, stays well under this. Anything larger is not the form. */
const MAX_BODY_BYTES = 64 * 1024;

const HTTP_STATUS: Record<ContactStatus, number> = {
  sent: 200,
  invalid: 400,
  "rate-limited": 429,
  unavailable: 503,
  failed: 502,
};

export async function handleContactRequest(
  request: Request,
  deps: FormDeps,
): Promise<Response> {
  const wantsJson = (request.headers.get("content-type") ?? "").includes(
    "application/json",
  );
  const reply = (body: ContactResponse) =>
    wantsJson
      ? Response.json(body, { status: HTTP_STATUS[body.status] })
      : new Response(null, {
          status: 303,
          headers: {
            Location: new URL(
              `/contact#${CONTACT_ANCHOR_PREFIX}${body.status}`,
              request.url,
            ).href,
          },
        });

  const input = await readInput(request, wantsJson);
  if (!input) return reply({ status: "invalid" });

  const parsed = parseSubmission(input);
  /* Success, without sending: a bot that filled the hidden field sees what a
     person would, so it has no reason to try again differently. */
  if (parsed.kind === "honeypot") return reply({ status: "sent" });
  if (parsed.kind === "invalid") {
    return reply({ status: "invalid", errors: parsed.errors });
  }

  const now = deps.now();
  if (
    !deps.perClient.take(clientKey(request), now) ||
    !deps.overall.take("all", now)
  ) {
    return reply({ status: "rate-limited" });
  }

  const config = formConfig(deps.env);
  if (!config.ok) {
    console.error(
      `contact form: refusing to send, ${config.missing.join(", ")} not set`,
    );
    return reply({ status: "unavailable" });
  }

  const { name, email, message } = parsed.fields;
  const result = await deps.createMailer(config.apiKey).send({
    from: FORM_SENDER,
    to: [CONTACT_INBOX],
    replyTo: [email],
    subject: `Contact form: ${name}`,
    text: `From: ${name} <${email}>\nSent with the form at /contact.\n\n${message}\n`,
  });
  if (!result.ok) {
    console.error(`contact form: send failed, ${result.error}`);
    return reply({ status: "failed" });
  }

  return reply({ status: "sent" });
}

async function readInput(
  request: Request,
  wantsJson: boolean,
): Promise<Record<string, unknown> | null> {
  let body: string;
  try {
    body = await request.text();
  } catch {
    return null;
  }
  if (new TextEncoder().encode(body).length > MAX_BODY_BYTES) return null;

  if (wantsJson) {
    try {
      const parsed: unknown = JSON.parse(body);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }

  /* The no-JS form posts `application/x-www-form-urlencoded`. */
  return Object.fromEntries(new URLSearchParams(body));
}

/** The client's address as Vercel reports it. Vercel overwrites
 *  `x-forwarded-for` at its edge, so the first entry is the connecting client
 *  there; anywhere else it is only as trustworthy as the proxy in front. */
function clientKey(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown"
  );
}
