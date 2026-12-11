/* The contact form's endpoint. Everything it decides is in
 * `@/lib/contact/form-handler`; this file only wires the real environment, the
 * Resend client and the limiters, so the specs can drive the handler with fakes.
 *
 * POST only: Next answers 405 for every method not exported here.
 */

import "server-only";

import { handleContactRequest } from "@/lib/contact/form-handler";
import { resendMailer } from "@/lib/contact/mailer";
import { createRateLimiter } from "@/lib/contact/rate-limit";

/* Module scope, so they live as long as the warm instance does — which is the
   whole of their reach. Best-effort: see `rate-limit.ts`. */
const perClient = createRateLimiter({ limit: 3, windowMs: 10 * 60 * 1000 });
/* Each sent form costs three of Resend's 100 free daily emails: the
   notification, its arrival in the inbox, and the forwarded copy. */
const overall = createRateLimiter({ limit: 10, windowMs: 60 * 60 * 1000 });

export async function POST(request: Request): Promise<Response> {
  return handleContactRequest(request, {
    env: process.env,
    createMailer: resendMailer,
    perClient,
    overall,
    now: Date.now,
  });
}
