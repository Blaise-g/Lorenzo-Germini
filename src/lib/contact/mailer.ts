/**
 * The three Resend calls the contact pipeline makes, behind one seam so the
 * handlers can be exercised with a fake. `resendMailer` is the only code that
 * talks to Resend, and it is only constructed after the environment check: the
 * SDK's constructor throws when it has no key.
 */

import { Resend } from "resend";

export type OutgoingAttachment = {
  filename?: string;
  /** Base64. */
  content: string;
  contentType?: string;
  contentId?: string;
};

export type OutgoingEmail = {
  from: string;
  to: string[];
  replyTo: string[];
  subject: string;
  text?: string;
  html?: string;
  headers?: Record<string, string>;
  attachments?: OutgoingAttachment[];
};

/** The fields of a received email the forward needs. */
export type ReceivedEmail = {
  from: string;
  subject: string;
  replyTo: string[];
  headers: Record<string, string>;
  rawDownloadUrl?: string;
  html?: string;
  text?: string;
};

export type MailResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export type Mailer = {
  send(
    email: OutgoingEmail,
    options?: { idempotencyKey?: string },
  ): Promise<MailResult<{ id: string }>>;
  getReceived(emailId: string): Promise<MailResult<ReceivedEmail>>;
  /** The original message as RFC 822 bytes, from the signed URL `getReceived`
   *  returns. */
  downloadRaw(url: string): Promise<MailResult<ArrayBuffer>>;
};

export function resendMailer(apiKey: string): Mailer {
  const resend = new Resend(apiKey);

  return {
    async send(email, options) {
      const { data, error } = await resend.emails.send(
        {
          from: email.from,
          to: email.to,
          replyTo: email.replyTo,
          subject: email.subject,
          /* The SDK's union wants at least one body. With HTML and no text,
             text is left out so Resend derives it — an empty string would opt
             out of that. With neither, an empty text stands in. */
          ...(email.html
            ? { html: email.html, ...(email.text ? { text: email.text } : {}) }
            : { text: email.text ?? "" }),
          headers: email.headers,
          attachments: email.attachments,
        },
        options?.idempotencyKey
          ? { idempotencyKey: options.idempotencyKey }
          : undefined,
      );
      return error || !data
        ? { ok: false, error: error?.message ?? "no response" }
        : { ok: true, value: { id: data.id } };
    },

    async getReceived(emailId) {
      const { data, error } = await resend.emails.receiving.get(emailId);
      if (error || !data) {
        return { ok: false, error: error?.message ?? "no response" };
      }
      return {
        ok: true,
        value: {
          from: data.from,
          subject: data.subject,
          replyTo: data.reply_to ?? [],
          headers: data.headers ?? {},
          rawDownloadUrl: data.raw?.download_url,
          html: data.html ?? undefined,
          text: data.text ?? undefined,
        },
      };
    },

    async downloadRaw(url) {
      try {
        const response = await fetch(url);
        if (!response.ok) {
          return {
            ok: false,
            error: `raw download returned ${response.status}`,
          };
        }
        return { ok: true, value: await response.arrayBuffer() };
      } catch (error) {
        return { ok: false, error: String(error) };
      }
    },
  };
}
