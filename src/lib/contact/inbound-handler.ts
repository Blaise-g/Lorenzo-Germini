/**
 * `POST /api/webhooks/resend`: a private copy of every message that reaches the
 * inbox, sent to `CONTACT_FORWARD_TO`.
 *
 * Not `resend.emails.receiving.forward()`. That helper re-sends the message
 * from a domain address with no Reply-To, so replying to the copy in Gmail would
 * answer the site rather than the sender. This does what it does — fetch the
 * received email, download the raw message, parse it — and sends the copy itself
 * with Reply-To set to the original sender.
 *
 * Status codes are for Resend's retry logic, not for a person: every message
 * that is deliberately not forwarded gets a 2xx so it is not retried, and only a
 * refusal (bad signature, missing configuration) or a failed Resend call gets
 * an error, the second kind so the delivery is retried. Retries cannot produce
 * a second copy: the send carries an idempotency key derived from the email id.
 */

import PostalMime, { type Address, type Email } from "postal-mime";
import { Webhook } from "standardwebhooks";

import {
  bareAddress,
  CONTACT_DOMAIN,
  CONTACT_INBOX,
  FORWARD_MARKER_HEADER,
  FORWARD_SENDER_ADDRESS,
  forwardConfig,
  type ContactEnv,
} from "@/lib/contact/addresses";
import type {
  Mailer,
  OutgoingAttachment,
  OutgoingEmail,
} from "@/lib/contact/mailer";

export type InboundDeps = {
  env: ContactEnv;
  createMailer: (apiKey: string) => Mailer;
};

export type InboundOutcome =
  | { status: "refused"; reason: "not-configured" | "bad-signature" }
  | {
      status: "ignored";
      reason: "event-type" | "recipient" | "loop";
    }
  | { status: "failed"; reason: "fetch" | "send" }
  | { status: "forwarded"; id: string };

/* Resend caps a message at 40 MB after base64. Past this the copy goes without
   its attachments, saying so, rather than not going at all. */
const MAX_ATTACHMENT_BASE64 = 35 * 1024 * 1024;

type ReceivedEvent = {
  type?: unknown;
  data?: {
    email_id?: unknown;
    from?: unknown;
    to?: unknown;
    cc?: unknown;
  };
};

export async function handleInboundWebhook(
  request: Request,
  deps: InboundDeps,
): Promise<Response> {
  const outcome = await decide(request, deps);
  const status =
    outcome.status === "refused"
      ? outcome.reason === "not-configured"
        ? 503
        : 401
      : outcome.status === "failed"
        ? 502
        : 200;
  return Response.json(outcome, { status });
}

async function decide(
  request: Request,
  deps: InboundDeps,
): Promise<InboundOutcome> {
  const config = forwardConfig(deps.env);
  if (!config.ok) {
    console.error(`inbound webhook: refusing, ${config.problem}`);
    return { status: "refused", reason: "not-configured" };
  }

  /* The raw body, byte for byte: the signature is over it, and a parse and
     re-serialise would break it. */
  const payload = await request.text();
  let event: ReceivedEvent;
  try {
    event = new Webhook(config.webhookSecret).verify(payload, {
      /* Resend delivers through Svix and names the headers `svix-*`; the
         Standard Webhooks names are the same scheme, accepted as a fallback. */
      "webhook-id": header(request, "svix-id", "webhook-id"),
      "webhook-timestamp": header(
        request,
        "svix-timestamp",
        "webhook-timestamp",
      ),
      "webhook-signature": header(
        request,
        "svix-signature",
        "webhook-signature",
      ),
    }) as ReceivedEvent;
  } catch {
    return { status: "refused", reason: "bad-signature" };
  }

  if (event.type !== "email.received") {
    return { status: "ignored", reason: "event-type" };
  }

  const data = event.data ?? {};
  const emailId = typeof data.email_id === "string" ? data.email_id : "";
  const recipients = [...strings(data.to), ...strings(data.cc)].map(
    bareAddress,
  );
  if (!emailId || !recipients.includes(CONTACT_INBOX)) {
    /* Bcc and list mail land here by design; the log keeps the drop visible. */
    console.info(
      `inbound webhook: not forwarding ${emailId || "(no id)"}, ${CONTACT_INBOX} is not in To or Cc`,
    );
    return { status: "ignored", reason: "recipient" };
  }

  /* Loop guard, first signal: a copy this route sent, come back. Needs no API
     call, so a loop costs nothing. */
  const sender = typeof data.from === "string" ? bareAddress(data.from) : "";
  if (sender === FORWARD_SENDER_ADDRESS) {
    return { status: "ignored", reason: "loop" };
  }
  /* The owner's own mail to the inbox — a reply pressed on a copy, whose
     Reply-To is the inbox — stays there instead of coming straight back. */
  if (sender === bareAddress(config.forwardTo)) {
    console.info(`inbound webhook: not forwarding ${emailId}, sent by owner`);
    return { status: "ignored", reason: "loop" };
  }

  const mailer = deps.createMailer(config.apiKey);
  const received = await mailer.getReceived(emailId);
  if (!received.ok) {
    console.error(
      `inbound webhook: fetching ${emailId} failed, ${received.error}`,
    );
    return { status: "failed", reason: "fetch" };
  }

  /* Second signal: the marker this route stamps on every copy, which survives
     another server rewriting the sender on the way back. */
  if (hasMarker(received.value.headers)) {
    return { status: "ignored", reason: "loop" };
  }

  let parsed: Email | null = null;
  if (received.value.rawDownloadUrl) {
    const raw = await mailer.downloadRaw(received.value.rawDownloadUrl);
    if (!raw.ok) {
      console.error(`inbound webhook: raw ${emailId} failed, ${raw.error}`);
      return { status: "failed", reason: "fetch" };
    }
    try {
      parsed = await PostalMime.parse(raw.value, {
        attachmentEncoding: "base64",
      });
    } catch (error) {
      /* A message the parser can't read still goes out, from the body Resend
         already parsed, just without its attachments. */
      console.error(`inbound webhook: parsing ${emailId} failed, ${error}`);
    }
    if (
      parsed?.headers.some(
        ({ key }) => key === FORWARD_MARKER_HEADER.toLowerCase(),
      )
    ) {
      return { status: "ignored", reason: "loop" };
    }
  }

  const copy = buildCopy({
    emailId,
    forwardTo: config.forwardTo,
    fallbackFrom: sender,
    received: received.value,
    parsed,
  });
  const sent = await mailer.send(copy, {
    idempotencyKey: `forward/${emailId}`,
  });
  if (!sent.ok) {
    console.error(
      `inbound webhook: forwarding ${emailId} failed, ${sent.error}`,
    );
    return { status: "failed", reason: "send" };
  }
  return { status: "forwarded", id: sent.value.id };
}

function buildCopy({
  emailId,
  forwardTo,
  fallbackFrom,
  received,
  parsed,
}: {
  emailId: string;
  forwardTo: string;
  fallbackFrom: string;
  received: {
    from: string;
    subject: string;
    replyTo: string[];
    html?: string;
    text?: string;
  };
  parsed: Email | null;
}): OutgoingEmail {
  const from = mailbox(parsed?.from);
  const originalAddress =
    from?.address || bareAddress(received.from) || fallbackFrom;

  /* Who the answer should go to: the original's own Reply-To — how the form
     notification points at the visitor — and its sender otherwise. The copy is
     a notification: replies are written from the Resend inbox, so they leave
     from hello@ and stay on record there. The copy's own Reply-To is the inbox,
     so a reply pressed by mistake in the private mailbox never reveals it to
     the sender; it lands back in the inbox instead. */
  const replyTo = [
    ...(parsed?.replyTo ?? []).flatMap((address) =>
      address.address
        ? [address.address]
        : (address.group ?? []).map((m) => m.address),
    ),
  ].filter(Boolean);
  const replyToFallback = received.replyTo.map(bareAddress).filter(Boolean);

  const displayName = sanitizeDisplayName(from?.name || originalAddress);
  const subject = stripControls(parsed?.subject ?? received.subject ?? "");

  let attachments: OutgoingAttachment[] = (parsed?.attachments ?? []).map(
    (attachment) => ({
      filename: attachment.filename ?? undefined,
      content: String(attachment.content),
      contentType: attachment.mimeType,
      contentId: attachment.contentId?.replace(/^<|>$/g, "") || undefined,
    }),
  );
  const answerTo =
    replyTo.length > 0
      ? replyTo
      : replyToFallback.length > 0
        ? replyToFallback
        : [originalAddress];
  const banner = `[Reply from the Resend inbox for ${CONTACT_INBOX}. Answer goes to: ${answerTo.join(", ")}]`;
  let text = `${banner}\n\n${parsed?.text ?? received.text ?? ""}`;
  let html = parsed?.html ?? received.html;
  if (html) html = `<p>${escapeHtml(banner)}</p>${html}`;

  const size = attachments.reduce(
    (total, { content }) => total + content.length,
    0,
  );
  if (size > MAX_ATTACHMENT_BASE64) {
    const note = `[${attachments.length} attachment(s) were too large to forward. Open the message in the Resend inbox to get them.]`;
    attachments = [];
    text = `${note}\n\n${text ?? ""}`;
    html = html ? `<p>${note}</p>${html}` : undefined;
  }

  return {
    from: `"${displayName} via ${CONTACT_DOMAIN}" <${FORWARD_SENDER_ADDRESS}>`,
    to: [forwardTo],
    replyTo: [CONTACT_INBOX],
    subject: subject.trim() ? subject : "(no subject)",
    text,
    html,
    headers: { [FORWARD_MARKER_HEADER]: emailId },
    attachments: attachments.length > 0 ? attachments : undefined,
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function header(request: Request, primary: string, fallback: string): string {
  return request.headers.get(primary) ?? request.headers.get(fallback) ?? "";
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function hasMarker(headers: Record<string, string>): boolean {
  const marker = FORWARD_MARKER_HEADER.toLowerCase();
  return Object.keys(headers).some((key) => key.toLowerCase() === marker);
}

function mailbox(address: Address | undefined) {
  return address && address.address ? address : undefined;
}

/** Control characters (line breaks, NUL, tab and the rest of C0, plus DEL)
 *  turned into spaces. A decoded RFC 2047 name or subject can carry them, and
 *  Resend refuses header values with line breaks or NUL — a refusal every
 *  webhook retry would repeat. */
function stripControls(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f]+/g, " ");
}

/** A display name inside a quoted string: no quotes, backslashes or line
 *  breaks, so it cannot close the quote or start a header — and no angle
 *  brackets, commas or semicolons, which are legal inside quotes but are what a
 *  lax address parser would split on to find a second address. */
function sanitizeDisplayName(name: string): string {
  return (
    stripControls(name)
      .replace(/["\\<>,;]/g, "")
      .trim()
      .slice(0, 80) || "Someone"
  );
}
