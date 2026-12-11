/* `/contact` in the browser. Every request the form makes to `/api/contact` is
 * answered by `page.route` here, so no test in this file reaches the route
 * handler with a valid submission — and therefore nothing here can send mail,
 * whatever the dev server's environment holds. What the handler decides is in
 * `contact-pipeline.spec.ts`; this file holds the page to rendering each
 * answer. The one exception is the no-JS test, which posts a submission the
 * server refuses at validation, before any send. */

import { expect, test, type Page, type Route } from "@playwright/test";

import { RESUME_DATA } from "@/data/resume-data";
import { HONEYPOT_FIELD } from "@/lib/contact/submission";

const copy = RESUME_DATA.contactPage;
const address = RESUME_DATA.contact.email;

function form(page: Page) {
  return {
    name: page.getByRole("textbox", { name: copy.labels.name, exact: true }),
    email: page.getByRole("textbox", { name: copy.labels.email, exact: true }),
    message: page.getByRole("textbox", {
      name: copy.labels.message,
      exact: true,
    }),
    submit: page.getByRole("button", { name: copy.submit }),
  };
}

async function fillValid(page: Page) {
  const fields = form(page);
  await fields.name.fill("Ada Lovelace");
  await fields.email.fill("ada@example.org");
  await fields.message.fill("I'd like to talk about a role.");
}

/** Answers the form's request with `status`/`body`, recording what was posted. */
async function stubContact(
  page: Page,
  answer: { status: number; body: unknown } | "abort",
) {
  const posted: unknown[] = [];
  await page.route("**/api/contact", async (route: Route) => {
    posted.push(route.request().postDataJSON());
    if (answer === "abort") return route.abort("failed");
    return route.fulfill({
      status: answer.status,
      contentType: "application/json",
      body: JSON.stringify(answer.body),
    });
  });
  return posted;
}

/** Waits for the form itself to hydrate: `novalidate` goes on only once its
 *  submit handler is live, so a test asserting that nothing was posted cannot
 *  pass on a page whose handler never attached. */
async function open(page: Page) {
  await page.goto("/contact");
  await expect(page.locator('form[action="/api/contact"]')).toHaveAttribute(
    "novalidate",
    "",
  );
}

test.describe("contact page", () => {
  test("publishes the address beside the form", async ({ page }) => {
    await page.goto("/contact");

    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Contact");
    await expect(
      page.getByRole("main").getByRole("link", { name: address }),
    ).toHaveAttribute("href", `mailto:${address}`);
    await expect(form(page).submit).toBeVisible();
  });

  test("labels every field, and keeps them at 16px on a phone", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/contact");
    const fields = form(page);

    await expect(fields.email).toHaveAttribute("type", "email");
    await expect(fields.email).toHaveAttribute("autocomplete", "email");
    await expect(fields.name).toHaveAttribute("autocomplete", "name");
    for (const field of [fields.name, fields.email, fields.message]) {
      /* 16px is the floor below which iOS Safari zooms the page on focus. */
      expect(await field.evaluate((el) => getComputedStyle(el).fontSize)).toBe(
        "16px",
      );
    }
  });

  test("keeps the honeypot out of sight, the tab order and the accessibility tree", async ({
    page,
  }) => {
    await page.goto("/contact");
    const trap = page.locator(`input[name="${HONEYPOT_FIELD}"]`);

    await expect(trap).toHaveCount(1);
    await expect(trap).toHaveAttribute("tabindex", "-1");
    /* Not exposed: a screen reader user must never be asked to fill it. */
    await expect(page.getByRole("textbox")).toHaveCount(3);
    const box = await trap.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return { width: rect.width, height: rect.height };
    });
    expect(box.width * box.height).toBeLessThanOrEqual(1);
  });

  test("shows inline errors on submit, focuses the first, and sends nothing", async ({
    page,
  }) => {
    const posted = await stubContact(page, {
      status: 200,
      body: { status: "sent" },
    });
    await open(page);
    const fields = form(page);

    await fields.email.fill("not-an-email");
    await fields.submit.click();

    await expect(fields.name).toBeFocused();
    await expect(fields.name).toHaveAttribute("aria-invalid", "true");
    await expect(fields.name).toHaveAccessibleDescription(
      copy.errors.nameEmpty,
    );
    await expect(fields.email).toHaveAccessibleDescription(
      copy.errors.emailInvalid,
    );
    await expect(fields.message).toHaveAccessibleDescription(
      new RegExp(copy.errors.messageEmpty),
    );
    expect(posted).toHaveLength(0);
  });

  test("clears a field's error as soon as it is corrected", async ({
    page,
  }) => {
    await open(page);
    const fields = form(page);

    await fields.submit.click();
    await expect(page.getByText(copy.errors.nameEmpty)).toBeVisible();

    await fields.name.fill("Ada");
    await expect(page.getByText(copy.errors.nameEmpty)).toHaveCount(0);
    await expect(fields.name).not.toHaveAttribute("aria-invalid", "true");
    /* The others stay flagged until they too are fixed. */
    await expect(page.getByText(copy.errors.emailEmpty)).toBeVisible();
  });

  test("disables the button while sending, then shows the sent state", async ({
    page,
  }) => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const posted: unknown[] = [];
    await page.route("**/api/contact", async (route) => {
      posted.push(route.request().postDataJSON());
      await gate;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ status: "sent" }),
      });
    });
    await open(page);
    await fillValid(page);

    await form(page).submit.click();
    const sending = page.getByRole("button", { name: copy.submitting });
    await expect(sending).toBeDisabled();
    release();

    const heading = page.getByRole("heading", { name: copy.sent.heading });
    await expect(heading).toBeFocused();
    await expect(page.getByText(copy.sent.body)).toBeVisible();
    await expect(form(page).submit).toHaveCount(0);
    expect(posted).toEqual([
      {
        name: "Ada Lovelace",
        email: "ada@example.org",
        message: "I'd like to talk about a role.",
        [HONEYPOT_FIELD]: "",
      },
    ]);

    await page.getByRole("button", { name: copy.sent.again }).click();
    await expect(form(page).name).toBeFocused();
    await expect(form(page).name).toHaveValue("");
  });

  const failures = [
    ["unavailable", 503, copy.failures.unavailable],
    ["failed", 502, copy.failures.failed],
    ["rate-limited", 429, copy.failures.rateLimited],
  ] as const;
  for (const [status, code, message] of failures) {
    test(`a ${status} answer keeps the message and offers the address`, async ({
      page,
    }) => {
      await stubContact(page, { status: code, body: { status } });
      await open(page);
      await fillValid(page);

      await form(page).submit.click();

      /* Scoped to `main`: Next's route announcer is an empty alert too. */
      const alert = page.getByRole("main").getByRole("alert");
      await expect(alert).toContainText(message);
      await expect(alert.getByRole("link", { name: address })).toHaveAttribute(
        "href",
        `mailto:${address}`,
      );
      /* Nothing typed is lost, and the button is usable again. */
      await expect(form(page).message).toHaveValue(
        "I'd like to talk about a role.",
      );
      await expect(form(page).submit).toBeEnabled();
    });
  }

  test("a dropped connection reads as a failed send, not as success", async ({
    page,
  }) => {
    await stubContact(page, "abort");
    await open(page);
    await fillValid(page);

    await form(page).submit.click();

    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      copy.failures.failed,
    );
    await expect(
      page.getByRole("heading", { name: copy.sent.heading }),
    ).toHaveCount(0);
  });

  test("renders the server's field errors inline", async ({ page }) => {
    await stubContact(page, {
      status: 400,
      body: {
        status: "invalid",
        errors: { message: copy.errors.messageTooLong },
      },
    });
    await open(page);
    await fillValid(page);

    await form(page).submit.click();

    await expect(form(page).message).toBeFocused();
    await expect(form(page).message).toHaveAccessibleDescription(
      new RegExp(copy.errors.messageTooLong),
    );
  });

  test("Cmd or Ctrl + Enter in the message sends", async ({ page }) => {
    const posted = await stubContact(page, {
      status: 200,
      body: { status: "sent" },
    });
    await open(page);
    await fillValid(page);

    await form(page).message.press("ControlOrMeta+Enter");

    await expect(
      page.getByRole("heading", { name: copy.sent.heading }),
    ).toBeVisible();
    expect(posted).toHaveLength(1);
  });
});

test.describe("contact page without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("a refused post lands back on the page with its note showing", async ({
    page,
  }) => {
    await page.goto("/contact");
    const invalid = page.locator("#contact-invalid");
    await expect(invalid).toBeHidden();

    /* Whitespace passes the browser's `required` check and fails the server's
       trim, so this reaches the route and is refused there — before any send. */
    const fields = form(page);
    await fields.name.fill("   ");
    await fields.email.fill("ada@example.org");
    await fields.message.fill("Hello");
    await fields.submit.click();

    await expect(page).toHaveURL(/\/contact#contact-invalid$/);
    await expect(invalid).toBeVisible();
    await expect(invalid).toHaveText(copy.noScriptNotes.invalid);
    await expect(page.locator("#contact-sent")).toBeHidden();
  });

  test("each status has a note the redirect can point at", async ({ page }) => {
    for (const status of [
      "sent",
      "invalid",
      "rate-limited",
      "unavailable",
      "failed",
    ]) {
      await page.goto(`/contact#contact-${status}`);
      await expect(page.locator(`#contact-${status}`), status).toBeVisible();
    }
  });
});
