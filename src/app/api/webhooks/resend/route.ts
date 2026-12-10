/* Resend's `email.received` webhook: forwards a private copy of each message
 * that reaches the inbox. Everything it decides is in
 * `@/lib/contact/inbound-handler`; this file only wires the real environment
 * and the Resend client, so the specs can drive the handler with fakes.
 *
 * Unset `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET` or `CONTACT_FORWARD_TO`
 * refuses every delivery with a 503 — there is no dev fallback, unlike the
 * Substack revalidation secret, because a fallback here would mean a known
 * secret could make the site send mail.
 */

import "server-only";

import { handleInboundWebhook } from "@/lib/contact/inbound-handler";
import { resendMailer } from "@/lib/contact/mailer";

export async function POST(request: Request): Promise<Response> {
  return handleInboundWebhook(request, {
    env: process.env,
    createMailer: resendMailer,
  });
}
