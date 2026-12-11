/**
 * The mail addresses the contact pipeline sends from and to, and the
 * environment it reads. No `server-only` and no `next/*` imports: the specs call
 * these modules directly in Node, the way `identityRefusal` is tested.
 *
 * Every address here is on the site's own domain, which is verified on Resend
 * with receiving on. The private copy's address is never in the repo: it is
 * `CONTACT_FORWARD_TO`, read at request time.
 */

export const CONTACT_DOMAIN = "lorenzogermini.com";

/** The public address and the hosted Resend inbox. `RESUME_DATA.contact.email`
 *  is pinned to this by a spec rather than imported, so the data module stays
 *  free of pipeline code. */
export const CONTACT_INBOX = `hello@${CONTACT_DOMAIN}`;

/** Sender of the form's notification to the inbox. Distinct from the forward
 *  sender below, so the inbound webhook can tell a form notification (forward
 *  it once) from a forwarded copy (never forward it again) by address alone. */
export const FORM_SENDER_ADDRESS = `form@${CONTACT_DOMAIN}`;
/* Quoted: a dot in an unquoted display name is obsolete RFC 5322 syntax, which a
   strict parser may refuse. */
export const FORM_SENDER = `"${CONTACT_DOMAIN} contact form" <${FORM_SENDER_ADDRESS}>`;

/** Sender of the private copy. Inbound mail from this address is a copy coming
 *  back and is never forwarded. */
export const FORWARD_SENDER_ADDRESS = `forward@${CONTACT_DOMAIN}`;

/** Stamped on every forwarded copy, carrying the inbound email id. The second,
 *  independent loop signal: checked on the fetched message, so a copy that comes
 *  back rewritten by another server's forwarding is still recognised. */
export const FORWARD_MARKER_HEADER = "X-Lorenzogermini-Forwarded";

/** The process environment, or a stand-in for it. */
export type ContactEnv = Readonly<Record<string, string | undefined>>;

/** Same shape the form validates against: permissive, it only rejects the
 *  obviously wrong. */
export const LOOKS_LIKE_EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;

function present(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export type FormConfig =
  | { ok: true; apiKey: string }
  | { ok: false; missing: string[] };

export function formConfig(env: ContactEnv): FormConfig {
  const apiKey = present(env.RESEND_API_KEY);
  return apiKey
    ? { ok: true, apiKey }
    : { ok: false, missing: ["RESEND_API_KEY"] };
}

export type ForwardConfig =
  | { ok: true; apiKey: string; webhookSecret: string; forwardTo: string }
  | { ok: false; problem: string };

export function forwardConfig(env: ContactEnv): ForwardConfig {
  const apiKey = present(env.RESEND_API_KEY);
  const webhookSecret = present(env.RESEND_WEBHOOK_SECRET);
  const forwardTo = present(env.CONTACT_FORWARD_TO);

  const missing = [
    apiKey ? null : "RESEND_API_KEY",
    webhookSecret ? null : "RESEND_WEBHOOK_SECRET",
    forwardTo ? null : "CONTACT_FORWARD_TO",
  ].filter((name): name is string => name !== null);
  if (missing.length > 0) {
    return { ok: false, problem: `missing ${missing.join(", ")}` };
  }

  if (!LOOKS_LIKE_EMAIL.test(forwardTo!)) {
    return { ok: false, problem: "CONTACT_FORWARD_TO is not an email address" };
  }
  /* A copy sent to the site's own domain would arrive as inbound mail again.
     The sender check would still stop it, but the configuration is wrong on its
     face, so it is refused rather than leaning on the guard. */
  if (domainOf(forwardTo!) === CONTACT_DOMAIN) {
    return {
      ok: false,
      problem: `CONTACT_FORWARD_TO must be outside ${CONTACT_DOMAIN}`,
    };
  }

  return {
    ok: true,
    apiKey: apiKey!,
    webhookSecret: webhookSecret!,
    forwardTo: forwardTo!,
  };
}

/** The bare, lower-cased address out of `addr` or `Name <addr>`. */
export function bareAddress(value: string): string {
  const angled = /<([^<>]+)>\s*$/.exec(value)?.[1];
  return (angled ?? value).trim().toLowerCase();
}

function domainOf(address: string): string {
  return bareAddress(address).split("@").at(-1) ?? "";
}
