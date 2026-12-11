/* The contact pipeline's two handlers, driven directly in Node with a fake
 * mailer — the same way `identityRefusal` is tested. Nothing here can reach
 * Resend: the handlers only ever see the fake, and the environment is a literal
 * object, never `process.env`.
 *
 * Signatures are computed here by hand from Svix's published scheme (HMAC-SHA256
 * over `id.timestamp.body`, keyed by the base64 half of a `whsec_` secret,
 * sent as `v1,<base64>`), not with the library the route verifies with, so a
 * wrong header name or a misread secret format fails here rather than agreeing
 * with itself. */

import { createHmac, randomBytes } from "node:crypto";

import { expect, test } from "@playwright/test";

import { RESUME_DATA } from "@/data/resume-data";
import {
  CONTACT_INBOX,
  FORM_SENDER_ADDRESS,
  FORWARD_MARKER_HEADER,
  FORWARD_SENDER_ADDRESS,
} from "@/lib/contact/addresses";
import { handleContactRequest } from "@/lib/contact/form-handler";
import { handleInboundWebhook } from "@/lib/contact/inbound-handler";
import type {
  Mailer,
  OutgoingEmail,
  ReceivedEmail,
} from "@/lib/contact/mailer";
import { createRateLimiter } from "@/lib/contact/rate-limit";
import { HONEYPOT_FIELD } from "@/lib/contact/submission";

/* A private-looking address that is obviously not one: the real one lives only
   in the deployment's environment. */
const FORWARD_TO = "copy@example.net";
const VISITOR = "ada@example.org";

type Sent = { email: OutgoingEmail; idempotencyKey?: string };

function fakeMailer({
  received,
  raw,
  sendFails = false,
  getFails = false,
}: {
  received?: Partial<ReceivedEmail>;
  raw?: string;
  sendFails?: boolean;
  getFails?: boolean;
} = {}) {
  const calls = { sent: [] as Sent[], gets: [] as string[], created: 0 };
  const create = (apiKey: string): Mailer => {
    expect(apiKey, "the mailer gets the configured key").toBe("re_test_key");
    calls.created += 1;
    return {
      async send(email, options) {
        calls.sent.push({ email, idempotencyKey: options?.idempotencyKey });
        return sendFails
          ? { ok: false, error: "simulated send failure" }
          : { ok: true, value: { id: `sent-${calls.sent.length}` } };
      },
      async getReceived(emailId) {
        calls.gets.push(emailId);
        if (getFails) return { ok: false, error: "simulated fetch failure" };
        return {
          ok: true,
          value: {
            from: VISITOR,
            subject: "Hello",
            replyTo: [],
            headers: {},
            rawDownloadUrl: raw ? "https://example.invalid/raw" : undefined,
            text: "Hello there",
            ...received,
          },
        };
      },
      async downloadRaw() {
        return raw
          ? { ok: true, value: new TextEncoder().encode(raw).buffer }
          : { ok: false, error: "no raw" };
      },
    };
  };
  return { create, calls };
}

/* ---------------------------------------------------------------- form --- */

const FORM_ENV = { RESEND_API_KEY: "re_test_key" };

function formDeps(
  overrides: Partial<Parameters<typeof handleContactRequest>[1]> = {},
) {
  const mailer = fakeMailer();
  return {
    mailer,
    deps: {
      env: FORM_ENV,
      createMailer: mailer.create,
      perClient: createRateLimiter({ limit: 3, windowMs: 600_000 }),
      overall: createRateLimiter({ limit: 100, windowMs: 3_600_000 }),
      now: () => 1_000_000,
      ...overrides,
    },
  };
}

function jsonPost(body: unknown, ip = "203.0.113.7") {
  return new Request("https://lorenzogermini.com/api/contact", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

const VALID = {
  name: "Ada Lovelace",
  email: VISITOR,
  message: "I'd like to talk about a role.",
  [HONEYPOT_FIELD]: "",
};

test.describe("contact form handler", () => {
  test("sends one plain-text notification to the inbox, replying to the visitor", async () => {
    const { deps, mailer } = formDeps();

    const response = await handleContactRequest(jsonPost(VALID), deps);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "sent" });
    expect(mailer.calls.sent).toHaveLength(1);
    const { email } = mailer.calls.sent[0];
    expect(email.to).toEqual([CONTACT_INBOX]);
    /* Decision 3: from an address on the domain, Reply-To the submitter. */
    expect(email.from).toContain(`<${FORM_SENDER_ADDRESS}>`);
    expect(email.replyTo).toEqual([VISITOR]);
    expect(email.subject).toContain("Ada Lovelace");
    expect(email.text).toContain(VALID.message);
    expect(email.text).toContain(VISITOR);
    expect(email.html).toBeUndefined();
  });

  test("a filled honeypot gets the success a person gets, and sends nothing", async () => {
    const { deps, mailer } = formDeps();

    const response = await handleContactRequest(
      jsonPost({ ...VALID, [HONEYPOT_FIELD]: "https://spam.example" }),
      deps,
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "sent" });
    expect(mailer.calls.created).toBe(0);
    expect(mailer.calls.sent).toHaveLength(0);
  });

  test("the honeypot is answered before the configuration is read", async () => {
    /* With no key at all, a bot still sees success: the route reveals nothing
       about its configuration to something that filled the trap. */
    const { deps, mailer } = formDeps({ env: {} });

    const response = await handleContactRequest(
      jsonPost({ ...VALID, [HONEYPOT_FIELD]: "x" }),
      deps,
    );

    expect(await response.json()).toEqual({ status: "sent" });
    expect(mailer.calls.created).toBe(0);
  });

  test("refuses invalid fields with an error for each, and sends nothing", async () => {
    const { deps, mailer } = formDeps();

    const response = await handleContactRequest(
      jsonPost({ name: "  ", email: "not-an-email", message: "" }),
      deps,
    );

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.status).toBe("invalid");
    expect(body.errors).toEqual({
      name: RESUME_DATA.contactPage.errors.nameEmpty,
      email: RESUME_DATA.contactPage.errors.emailInvalid,
      message: RESUME_DATA.contactPage.errors.messageEmpty,
    });
    expect(mailer.calls.sent).toHaveLength(0);
  });

  test("holds the length limits at their boundaries", async () => {
    const cases: [Partial<typeof VALID>, number][] = [
      [{ name: "n".repeat(100) }, 200],
      [{ name: "n".repeat(101) }, 400],
      [{ message: "m".repeat(5000) }, 200],
      [{ message: "m".repeat(5001) }, 400],
      [{ email: `${"a".repeat(242)}@example.org` }, 200],
      [{ email: `${"a".repeat(243)}@example.org` }, 400],
    ];
    for (const [override, status] of cases) {
      const { deps } = formDeps();
      const response = await handleContactRequest(
        jsonPost({ ...VALID, ...override }),
        deps,
      );
      expect(response.status, JSON.stringify(override).slice(0, 40)).toBe(
        status,
      );
    }
  });

  test("refuses a line break in the name, which would land in the subject", async () => {
    const { deps, mailer } = formDeps();

    const response = await handleContactRequest(
      jsonPost({ ...VALID, name: "Ada\r\nBcc: victim@example.com" }),
      deps,
    );

    expect(response.status).toBe(400);
    expect(mailer.calls.sent).toHaveLength(0);
  });

  test("without RESEND_API_KEY it answers 503 with a status the page can explain", async () => {
    const { deps, mailer } = formDeps({ env: { RESEND_API_KEY: "  " } });

    const response = await handleContactRequest(jsonPost(VALID), deps);

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: "unavailable" });
    expect(mailer.calls.created).toBe(0);
  });

  test("a failed send is reported as failed, not as sent", async () => {
    const mailer = fakeMailer({ sendFails: true });
    const { deps } = formDeps({ createMailer: mailer.create });

    const response = await handleContactRequest(jsonPost(VALID), deps);

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ status: "failed" });
  });

  test("limits each client address, and not its neighbours", async () => {
    const { deps, mailer } = formDeps();

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const ok = await handleContactRequest(
        jsonPost(VALID, "198.51.100.1"),
        deps,
      );
      expect(ok.status).toBe(200);
    }
    const limited = await handleContactRequest(
      jsonPost(VALID, "198.51.100.1, 10.0.0.1"),
      deps,
    );
    expect(limited.status).toBe(429);
    expect(await limited.json()).toEqual({ status: "rate-limited" });

    const neighbour = await handleContactRequest(
      jsonPost(VALID, "198.51.100.2"),
      deps,
    );
    expect(neighbour.status).toBe(200);
    expect(mailer.calls.sent).toHaveLength(4);
  });

  test("the window slides: a limited client can send again once it has passed", async () => {
    let now = 0;
    const { deps } = formDeps({ now: () => now });

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await handleContactRequest(jsonPost(VALID), deps);
    }
    expect((await handleContactRequest(jsonPost(VALID), deps)).status).toBe(
      429,
    );

    now = 600_000;
    expect((await handleContactRequest(jsonPost(VALID), deps)).status).toBe(
      200,
    );
  });

  test("the overall limit brakes every client together", async () => {
    const { deps } = formDeps({
      overall: createRateLimiter({ limit: 2, windowMs: 3_600_000 }),
    });

    expect(
      (await handleContactRequest(jsonPost(VALID, "a"), deps)).status,
    ).toBe(200);
    expect(
      (await handleContactRequest(jsonPost(VALID, "b"), deps)).status,
    ).toBe(200);
    expect(
      (await handleContactRequest(jsonPost(VALID, "c"), deps)).status,
    ).toBe(429);
  });

  test("a form post without JavaScript is answered with a 303 to the status anchor", async () => {
    const { deps, mailer } = formDeps();
    const post = (fields: Record<string, string>) =>
      new Request("https://lorenzogermini.com/api/contact", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(fields).toString(),
      });

    const sent = await handleContactRequest(post(VALID), deps);
    expect(sent.status).toBe(303);
    expect(sent.headers.get("location")).toBe(
      "https://lorenzogermini.com/contact#contact-sent",
    );
    expect(mailer.calls.sent).toHaveLength(1);

    const invalid = await handleContactRequest(
      post({ ...VALID, email: "" }),
      deps,
    );
    expect(invalid.headers.get("location")).toBe(
      "https://lorenzogermini.com/contact#contact-invalid",
    );
  });

  test("refuses a body that is not an object", async () => {
    const { deps, mailer } = formDeps();
    for (const body of ["[]", "null", "{not json"]) {
      const response = await handleContactRequest(
        new Request("https://lorenzogermini.com/api/contact", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body,
        }),
        deps,
      );
      expect(response.status, body).toBe(400);
    }
    expect(mailer.calls.created).toBe(0);
  });
});

/* ------------------------------------------------------------- webhook --- */

const SECRET = `whsec_${randomBytes(24).toString("base64")}`;
const WEBHOOK_ENV = {
  RESEND_API_KEY: "re_test_key",
  RESEND_WEBHOOK_SECRET: SECRET,
  CONTACT_FORWARD_TO: FORWARD_TO,
};

function sign(
  body: string,
  {
    secret = SECRET,
    id = "msg_test",
    timestamp = Math.floor(Date.now() / 1000),
  } = {},
) {
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const signature = createHmac("sha256", key)
    .update(`${id}.${timestamp}.${body}`)
    .digest("base64");
  return {
    "svix-id": id,
    "svix-timestamp": String(timestamp),
    "svix-signature": `v1,${signature}`,
  };
}

function receivedEvent(data: Record<string, unknown> = {}) {
  return {
    type: "email.received",
    created_at: "2026-12-10T10:00:00.000Z",
    data: {
      email_id: "email_123",
      created_at: "2026-12-10T10:00:00.000Z",
      from: VISITOR,
      to: [CONTACT_INBOX],
      cc: [],
      bcc: [],
      received_for: [],
      message_id: "<abc@example.org>",
      subject: "Hello",
      attachments: [],
      ...data,
    },
  };
}

function webhook(event: unknown, headers?: Record<string, string>) {
  const body = JSON.stringify(event);
  return new Request("https://lorenzogermini.com/api/webhooks/resend", {
    method: "POST",
    headers: { "content-type": "application/json", ...(headers ?? sign(body)) },
    body,
  });
}

/* A raw message the way the inbox receives one, CRLF line endings and all. */
function rawMessage(headers: string[], body: string) {
  return [...headers, "MIME-Version: 1.0", "", body].join("\r\n");
}

const FORM_NOTIFICATION_RAW = rawMessage(
  [
    `From: lorenzogermini.com contact form <${FORM_SENDER_ADDRESS}>`,
    `To: ${CONTACT_INBOX}`,
    `Reply-To: ${VISITOR}`,
    "Subject: Contact form: Ada Lovelace",
    "Content-Type: text/plain; charset=utf-8",
  ],
  "I'd like to talk about a role.",
);

test.describe("inbound forwarding webhook", () => {
  for (const missing of [
    "RESEND_API_KEY",
    "RESEND_WEBHOOK_SECRET",
    "CONTACT_FORWARD_TO",
  ] as const) {
    test(`refuses with 503 when ${missing} is unset`, async () => {
      const mailer = fakeMailer();
      const env = { ...WEBHOOK_ENV, [missing]: undefined };

      const response = await handleInboundWebhook(webhook(receivedEvent()), {
        env,
        createMailer: mailer.create,
      });

      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({
        status: "refused",
        reason: "not-configured",
      });
      expect(mailer.calls.created).toBe(0);
    });
  }

  test("refuses a forward address on the site's own domain", async () => {
    const mailer = fakeMailer();

    const response = await handleInboundWebhook(webhook(receivedEvent()), {
      env: { ...WEBHOOK_ENV, CONTACT_FORWARD_TO: "copy@lorenzogermini.com" },
      createMailer: mailer.create,
    });

    expect(response.status).toBe(503);
    expect(mailer.calls.created).toBe(0);
  });

  const badSignatures: [string, () => Request][] = [
    ["no signature headers", () => webhook(receivedEvent(), {})],
    [
      "a signature made with another secret",
      () => {
        const event = receivedEvent();
        return webhook(
          event,
          sign(JSON.stringify(event), {
            secret: `whsec_${randomBytes(24).toString("base64")}`,
          }),
        );
      },
    ],
    [
      "a body changed after signing",
      () => {
        const signed = sign(JSON.stringify(receivedEvent()));
        return webhook(receivedEvent({ to: ["someone@example.com"] }), signed);
      },
    ],
    [
      "a signature older than the replay window",
      () => {
        const event = receivedEvent();
        return webhook(
          event,
          sign(JSON.stringify(event), {
            timestamp: Math.floor(Date.now() / 1000) - 60 * 60,
          }),
        );
      },
    ],
  ];
  for (const [name, request] of badSignatures) {
    test(`refuses ${name} with 401 and touches nothing`, async () => {
      const mailer = fakeMailer({ raw: FORM_NOTIFICATION_RAW });

      const response = await handleInboundWebhook(request(), {
        env: WEBHOOK_ENV,
        createMailer: mailer.create,
      });

      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({
        status: "refused",
        reason: "bad-signature",
      });
      expect(mailer.calls.gets).toHaveLength(0);
      expect(mailer.calls.sent).toHaveLength(0);
    });
  }

  test("ignores other event types with a 2xx, so they are not retried", async () => {
    const mailer = fakeMailer();

    const response = await handleInboundWebhook(
      webhook({ ...receivedEvent(), type: "email.delivered" }),
      { env: WEBHOOK_ENV, createMailer: mailer.create },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: "ignored",
      reason: "event-type",
    });
    expect(mailer.calls.gets).toHaveLength(0);
  });

  test("ignores mail not addressed to the inbox", async () => {
    const mailer = fakeMailer({ raw: FORM_NOTIFICATION_RAW });

    const response = await handleInboundWebhook(
      webhook(receivedEvent({ to: ["sales@lorenzogermini.com"] })),
      { env: WEBHOOK_ENV, createMailer: mailer.create },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: "ignored",
      reason: "recipient",
    });
    expect(mailer.calls.gets).toHaveLength(0);
    expect(mailer.calls.sent).toHaveLength(0);
  });

  test("matches the inbox however the recipient is written, and in Cc", async () => {
    for (const recipients of [
      { to: ["Lorenzo <Hello@LorenzoGermini.com>"] },
      { to: ["someone@example.com"], cc: [CONTACT_INBOX] },
    ]) {
      const mailer = fakeMailer({ raw: FORM_NOTIFICATION_RAW });

      const response = await handleInboundWebhook(
        webhook(receivedEvent(recipients)),
        { env: WEBHOOK_ENV, createMailer: mailer.create },
      );

      expect(await response.json(), JSON.stringify(recipients)).toMatchObject({
        status: "forwarded",
      });
    }
  });

  test("loop guard: a copy from the forward sender is dropped before any API call", async () => {
    const mailer = fakeMailer({ raw: FORM_NOTIFICATION_RAW });

    const response = await handleInboundWebhook(
      webhook(
        receivedEvent({
          from: `"Ada via lorenzogermini.com" <${FORWARD_SENDER_ADDRESS}>`,
        }),
      ),
      { env: WEBHOOK_ENV, createMailer: mailer.create },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: "ignored",
      reason: "loop",
    });
    expect(mailer.calls.gets).toHaveLength(0);
    expect(mailer.calls.sent).toHaveLength(0);
  });

  test("loop guard: a copy carrying the marker is dropped whatever its sender", async () => {
    /* Rewritten on the way back — another server's forwarding replaced the
       sender — but still stamped. Header names are case-insensitive. */
    const mailer = fakeMailer({
      raw: FORM_NOTIFICATION_RAW,
      received: {
        headers: { [FORWARD_MARKER_HEADER.toLowerCase()]: "email_1" },
      },
    });

    const response = await handleInboundWebhook(webhook(receivedEvent()), {
      env: WEBHOOK_ENV,
      createMailer: mailer.create,
    });

    expect(await response.json()).toEqual({
      status: "ignored",
      reason: "loop",
    });
    expect(mailer.calls.sent).toHaveLength(0);
  });

  test("loop guard: the marker is also found in the raw message", async () => {
    const mailer = fakeMailer({
      raw: rawMessage(
        [
          `From: ${VISITOR}`,
          `To: ${CONTACT_INBOX}`,
          `${FORWARD_MARKER_HEADER}: email_1`,
          "Subject: Hello",
        ],
        "Hello",
      ),
    });

    const response = await handleInboundWebhook(webhook(receivedEvent()), {
      env: WEBHOOK_ENV,
      createMailer: mailer.create,
    });

    expect(await response.json()).toEqual({
      status: "ignored",
      reason: "loop",
    });
    expect(mailer.calls.sent).toHaveLength(0);
  });

  test("forwards a form notification once, replying to the visitor", async () => {
    const mailer = fakeMailer({ raw: FORM_NOTIFICATION_RAW });

    const response = await handleInboundWebhook(
      webhook(receivedEvent({ from: FORM_SENDER_ADDRESS })),
      { env: WEBHOOK_ENV, createMailer: mailer.create },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: "forwarded",
      id: "sent-1",
    });
    expect(mailer.calls.sent).toHaveLength(1);
    const { email, idempotencyKey } = mailer.calls.sent[0];
    expect(email.to).toEqual([FORWARD_TO]);
    /* The copy names who to answer; a reply pressed on it goes back to the
       inbox, never from the private mailbox to the visitor. */
    expect(email.replyTo).toEqual([CONTACT_INBOX]);
    expect(email.text).toContain(`Answer goes to: ${VISITOR}`);
    /* Sent from the forward sender, so if it ever comes back it is dropped. */
    expect(email.from).toContain(`<${FORWARD_SENDER_ADDRESS}>`);
    expect(email.headers).toEqual({ [FORWARD_MARKER_HEADER]: "email_123" });
    expect(email.subject).toBe("Contact form: Ada Lovelace");
    expect(email.text).toContain("I'd like to talk about a role.");
    /* A retried delivery cannot produce a second copy. */
    expect(idempotencyKey).toBe("forward/email_123");
  });

  test("forwards ordinary mail with Reply-To its sender, carrying attachments", async () => {
    const raw = rawMessage(
      [
        "From: Grace Hopper <grace@example.com>",
        `To: ${CONTACT_INBOX}`,
        "Subject: Notes",
        'Content-Type: multipart/mixed; boundary="b"',
      ],
      [
        "--b",
        "Content-Type: text/plain; charset=utf-8",
        "",
        "See attached.",
        "--b",
        'Content-Type: text/plain; name="notes.txt"',
        'Content-Disposition: attachment; filename="notes.txt"',
        "Content-Transfer-Encoding: base64",
        "",
        Buffer.from("attached notes").toString("base64"),
        "--b--",
      ].join("\r\n"),
    );
    const mailer = fakeMailer({ raw });

    await handleInboundWebhook(
      webhook(receivedEvent({ from: "grace@example.com" })),
      { env: WEBHOOK_ENV, createMailer: mailer.create },
    );

    const { email } = mailer.calls.sent[0];
    expect(email.replyTo).toEqual([CONTACT_INBOX]);
    expect(email.text).toContain("Answer goes to: grace@example.com");
    expect(email.from).toBe(
      `"Grace Hopper via lorenzogermini.com" <${FORWARD_SENDER_ADDRESS}>`,
    );
    expect(email.text).toContain("See attached.");
    expect(email.attachments).toHaveLength(1);
    expect(email.attachments![0].filename).toBe("notes.txt");
    expect(
      Buffer.from(email.attachments![0].content, "base64").toString(),
    ).toBe("attached notes");
  });

  test("a display name cannot break out of the quoted From", async () => {
    const mailer = fakeMailer({
      raw: rawMessage(
        [
          'From: "Evil\\" <x@y.z>, \\"Name" <evil@example.com>',
          `To: ${CONTACT_INBOX}`,
          "Subject: Hi",
        ],
        "Hi",
      ),
    });

    await handleInboundWebhook(webhook(receivedEvent()), {
      env: WEBHOOK_ENV,
      createMailer: mailer.create,
    });

    const { from } = mailer.calls.sent[0].email;
    /* Exactly one quoted phrase and one angle address: ours. */
    expect(from.match(/"/g)).toHaveLength(2);
    expect(from.endsWith(`<${FORWARD_SENDER_ADDRESS}>`)).toBe(true);
    expect(from.match(/</g)).toHaveLength(1);
  });

  test("control characters decoded from a name or subject never reach a header", async () => {
    /* RFC 2047 encoded-words: "Bad\u0000\tName" and "Sub\u0000ject\nX-Evil: 1". */
    const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
    const mailer = fakeMailer({
      raw: rawMessage(
        [
          `From: =?UTF-8?B?${b64("Bad\u0000\tName")}?= <evil@example.com>`,
          `To: ${CONTACT_INBOX}`,
          `Subject: =?UTF-8?B?${b64("Sub\u0000ject\nX-Evil: 1")}?=`,
        ],
        "Hi",
      ),
    });

    const response = await handleInboundWebhook(webhook(receivedEvent()), {
      env: WEBHOOK_ENV,
      createMailer: mailer.create,
    });

    expect(response.status).toBe(200);
    const { from, subject } = mailer.calls.sent[0].email;
    for (const value of [from, subject]) {
      expect(value).not.toMatch(/[\u0000-\u001f\u007f]/);
    }
    expect(from).toContain("Bad Name");
  });

  test("a raw message the parser can't read is still forwarded from Resend's body", async () => {
    const mailer = fakeMailer({ raw: "not a message" });
    const PostalMime = (await import("postal-mime")).default;
    const original = PostalMime.parse;
    PostalMime.parse = async () => {
      throw new Error("simulated parse failure");
    };
    try {
      const response = await handleInboundWebhook(webhook(receivedEvent()), {
        env: WEBHOOK_ENV,
        createMailer: mailer.create,
      });
      expect(response.status).toBe(200);
      expect(mailer.calls.sent).toHaveLength(1);
      expect(mailer.calls.sent[0].email.text).toContain("Hello there");
    } finally {
      PostalMime.parse = original;
    }
  });

  test("the owner's own mail to the inbox stays there, so a mistaken reply can't bounce back", async () => {
    const mailer = fakeMailer();

    const response = await handleInboundWebhook(
      webhook(receivedEvent({ from: `Me <${FORWARD_TO}>` })),
      { env: WEBHOOK_ENV, createMailer: mailer.create },
    );

    expect(response.status).toBe(200);
    expect(mailer.calls.sent).toHaveLength(0);
  });

  test("a failed fetch or send answers 502 so Resend retries", async () => {
    for (const failure of [{ getFails: true }, { sendFails: true }]) {
      const mailer = fakeMailer({ raw: FORM_NOTIFICATION_RAW, ...failure });

      const response = await handleInboundWebhook(webhook(receivedEvent()), {
        env: WEBHOOK_ENV,
        createMailer: mailer.create,
      });

      expect(response.status, JSON.stringify(failure)).toBe(502);
      expect((await response.json()).status).toBe("failed");
    }
  });
});

test.describe("contact addresses", () => {
  test("the published address is the inbox the pipeline serves", () => {
    expect(RESUME_DATA.contact.email).toBe(CONTACT_INBOX);
  });
});

/* Over HTTP against the running dev server — only requests that cannot reach a
   send: an unsigned webhook is refused before any Resend call, whether or not
   that server has the variables set. */
test.describe("contact routes on the dev server", () => {
  test("the webhook refuses an unsigned delivery without crashing", async ({
    request,
  }) => {
    const response = await request.post("/api/webhooks/resend", {
      data: receivedEvent(),
    });

    /* 503 on a server without the variables, 401 on one with them; never a
       2xx and never a 500. */
    expect([401, 503]).toContain(response.status());
    expect((await response.json()).status).toBe("refused");
  });

  test("both endpoints are POST only", async ({ request }) => {
    expect((await request.get("/api/webhooks/resend")).status()).toBe(405);
    expect((await request.get("/api/contact")).status()).toBe(405);
  });

  test("the form endpoint validates before anything else", async ({
    request,
  }) => {
    const response = await request.post("/api/contact", {
      data: { name: "", email: "", message: "" },
    });

    expect(response.status()).toBe(400);
    expect((await response.json()).status).toBe("invalid");
  });
});
