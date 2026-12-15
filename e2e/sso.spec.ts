import {
  type APIRequestContext,
  type Page,
  expect,
  test,
} from "@playwright/test";

/**
 * End-to-end tests against a running CARE 3.1 stack (see README). The
 * backend's care_auth must list a provider named E2E_PROVIDER_NAME at a test
 * OpenID Connect provider with an interactive login form, such as
 * navikt/mock-oauth2-server (form fields `username` and `claims`).
 */

const CARE_FE_URL = process.env.CARE_FE_URL ?? "http://localhost:4031";
const PROVIDER_NAME = process.env.E2E_PROVIDER_NAME ?? "Mock SSO";
const USER_EMAIL = process.env.E2E_USER_EMAIL ?? "care-nurse@care.test";
const PLUG_ORIGIN = process.env.E2E_PLUG_ORIGIN ?? "http://127.0.0.1:4232";
const IDP_ORIGIN = process.env.E2E_IDP_ORIGIN ?? "http://localhost:8090";
const OWN_PROFILE = "/user/profile";
const CARE_API_URL = process.env.E2E_CARE_API_URL ?? "http://127.0.0.1:9031";
const USERNAME = process.env.E2E_USERNAME ?? "care-nurse";
const PASSWORD = process.env.E2E_PASSWORD ?? "Ohcn@123";
// One stable identity at the provider: CARE refuses to re-link an account to
// a different subject, as it should.
const SUBJECT = "e2e-care-nurse";

const ssoButton = (page: Page) =>
  page.getByRole("button", { name: `Sign in with ${PROVIDER_NAME}` });

/** At the provider's login form: sign in as `subject` with these claims. */
async function signInAtProvider(
  page: Page,
  subject: string,
  claims: Record<string, unknown>,
) {
  await page.waitForURL((url) => url.origin === IDP_ORIGIN);
  await page.locator("input[name=username]").fill(subject);
  await page.locator("textarea[name=claims]").fill(JSON.stringify(claims));
  await page.locator("input[type=submit]").click();
}

/** Remove the test user's linked identities, signing in with the password. */
async function resetLinks(request: APIRequestContext) {
  const login = await request.post(`${CARE_API_URL}/api/v1/auth/login/`, {
    data: { username: USERNAME, password: PASSWORD },
  });
  expect(login.ok()).toBe(true);
  const headers = { Authorization: `Bearer ${(await login.json()).access}` };
  const base = `${CARE_API_URL}/api/care_auth/identities/`;
  const identities: { id: string }[] = await (
    await request.get(base, { headers })
  ).json();
  for (const { id } of identities) {
    await request.delete(`${base}${id}/`, { headers });
  }
}

test.beforeAll(async ({ request }) => resetLinks(request));
test.afterAll(async ({ request }) => resetLinks(request));

test("sign in with SSO, follow ?redirect=, then unlink", async ({ page }) => {
  const redirect = `${CARE_FE_URL}${OWN_PROFILE}`;
  await page.goto(`/login?redirect=${encodeURIComponent(redirect)}`);
  await ssoButton(page).click();
  await signInAtProvider(page, SUBJECT, {
    email: USER_EMAIL,
    email_verified: true,
  });

  await page.waitForURL((url) => url.pathname === OWN_PROFILE);
  expect(page.url()).not.toContain("sso_ticket");
  expect(
    await page.evaluate(() => !!localStorage.getItem("care_access_token")),
  ).toBe(true);

  const section = page.getByTestId("sso-accounts");
  await expect(section).toContainText(PROVIDER_NAME);
  await expect(section).toContainText(`Linked as ${USER_EMAIL}`);

  await section
    .getByRole("button", { name: `Unlink ${PROVIDER_NAME}` })
    .click();
  await page.getByRole("button", { name: "Unlink", exact: true }).click();
  await expect(section).toContainText("No accounts linked yet");
});

test("an unknown account gets a clear message, not a sign-in", async ({
  page,
}) => {
  await page.goto("/login");
  await ssoButton(page).click();
  await signInAtProvider(page, `stranger-${Date.now()}`, {
    email: "nobody@example.org",
    email_verified: true,
  });
  await page.waitForURL((url) => url.pathname === "/login");
  await expect(page.getByRole("alert")).toContainText(
    "No CARE account matches this sign-in",
  );
  expect(page.url()).not.toContain("sso_error");
  expect(
    await page.evaluate(() => localStorage.getItem("care_access_token")),
  ).toBeNull();
});

test("an unverified email is not used to find the account", async ({
  page,
}) => {
  await page.goto("/login");
  await ssoButton(page).click();
  await signInAtProvider(page, `unverified-${Date.now()}`, {
    email: USER_EMAIL,
    email_verified: false,
  });
  await page.waitForURL((url) => url.pathname === "/login");
  await expect(page.getByRole("alert")).toContainText("isn't verified");
});

test("a forged ticket does not sign in", async ({ page }) => {
  await page.goto("/login#sso_ticket=forged-ticket");
  await expect(page.getByRole("alert")).toContainText("Single sign-on failed");
  expect(page.url()).not.toContain("sso_ticket");
  expect(
    await page.evaluate(() => localStorage.getItem("care_access_token")),
  ).toBeNull();
});

test("buttons follow the staff form only", async ({ page }) => {
  await page.goto("/login");
  await expect(ssoButton(page)).toBeVisible();
  await page.getByRole("button", { name: /^forgot password\?$/i }).click();
  await expect(ssoButton(page)).toHaveCount(0);
  await page.getByRole("button", { name: /back to (login|sign-in)/i }).click();
  await expect(ssoButton(page)).toBeVisible();

  const patientTab = page.getByRole("tab", { name: /patient/i });
  if (await patientTab.count()) {
    await patientTab.click();
    await expect(ssoButton(page)).toHaveCount(0);
    await page.getByRole("tab", { name: /staff/i }).click();
    await expect(ssoButton(page)).toBeVisible();
  }
});

test("with the passkey plug too, both show under one divider", async ({
  page,
}) => {
  await page.goto("/login");
  await expect(ssoButton(page)).toBeVisible();
  const passkey = page.getByRole("button", { name: /sign in with a passkey/i });
  // The two plugs load independently; give the passkey one time to arrive.
  const hasPasskeys = await passkey
    .waitFor({ timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  test.skip(!hasPasskeys, "care_passkeys_fe is not enabled");
  await expect(
    page.locator(".cpk-divider:visible, .cau-divider:visible"),
  ).toHaveCount(1);
  const passkeyBox = await passkey.boundingBox();
  const ssoBox = await ssoButton(page).boundingBox();
  expect(ssoBox!.y).toBeGreaterThan(passkeyBox!.y);
});

test("the login page stays stock when the provider list fails", async ({
  page,
}) => {
  await page.route("**/api/care_auth/sso/providers/", (route) => route.abort());
  await page.goto("/login");
  await expect(page.getByRole("textbox", { name: /username/i })).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page.locator("[data-testid=sso-login]")).toHaveCount(0);
});

const VIEWPORTS = [
  { width: 1280, height: 720 },
  { width: 1280, height: 768 },
  { width: 1366, height: 768 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];

test("buttons stay clickable and nothing overlaps at common sizes", async ({
  page,
}) => {
  for (const viewport of VIEWPORTS) {
    await test.step(`${viewport.width}x${viewport.height}`, async () => {
      await page.setViewportSize(viewport);
      await page.goto("/login");
      await expect(ssoButton(page)).toBeVisible();
      await expect(page.locator("#app-loading")).toHaveCount(0);
      await ssoButton(page).scrollIntoViewIfNeeded();
      // What a click at the button's centre would actually hit.
      const hit = await ssoButton(page).evaluate((button) => {
        const r = button.getBoundingClientRect();
        const top = document.elementFromPoint(
          r.x + r.width / 2,
          r.y + r.height / 2,
        );
        return !!top && (top === button || button.contains(top));
      });
      expect(hit, "the SSO button receives the click").toBe(true);

      // Host controls don't overlap each other either (care_fe's footer and
      // the language picker were the ones that collided).
      const overlaps = await page.evaluate(() => {
        const boxes = Array.from(
          document.querySelectorAll<HTMLElement>(
            "main button, main a, main input, main [role=combobox]",
          ),
        )
          .filter((el) => el.getClientRects().length)
          .map((el) => ({
            name: (el.textContent || el.id || el.tagName).trim().slice(0, 30),
            r: el.getBoundingClientRect(),
          }));
        const hits: string[] = [];
        for (const [i, a] of boxes.entries()) {
          for (const b of boxes.slice(i + 1)) {
            if (a.r.width === 0 || b.r.width === 0) continue;
            const x =
              Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
            const y =
              Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
            const nested =
              a.r.left <= b.r.left &&
              a.r.right >= b.r.right &&
              a.r.top <= b.r.top &&
              a.r.bottom >= b.r.bottom;
            const nestedB =
              b.r.left <= a.r.left &&
              b.r.right >= a.r.right &&
              b.r.top <= a.r.top &&
              b.r.bottom >= a.r.bottom;
            if (x > 1 && y > 1 && !nested && !nestedB) {
              hits.push(`${a.name} × ${b.name}`);
            }
          }
        }
        return hits;
      });
      expect(overlaps, "overlapping host controls").toEqual([]);
    });
  }
});

/* ------------------------------------------------------------------------ */
/* Style safety: the plug must not change how any host element looks.       */
/* ------------------------------------------------------------------------ */

const STYLE_PROPS = [
  "color",
  "background-color",
  "background-image",
  "font-family",
  "font-size",
  "font-weight",
  "line-height",
  "letter-spacing",
  "text-transform",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "border-top-width",
  "border-top-color",
  "border-top-style",
  "border-bottom-color",
  "border-radius",
  "box-shadow",
  "outline-color",
  "opacity",
  "display",
  "gap",
];

const ROOT_VARIABLES = [
  "--primary",
  "--primary-700",
  "--color-primary-700",
  "--background",
  "--foreground",
  "--border",
  "--radius",
  "--radius-lg",
  "--font-sans",
  "--spacing",
];

/** Computed styles of every host element (plug elements excluded). */
async function hostStyleSnapshot(page: Page) {
  return page.evaluate(
    ({ props, vars }) => {
      const isPlug = (el: Element) =>
        !!el.closest(
          ".care-auth-fe, [data-care-auth-slot], .care-passkeys-fe, [data-care-passkeys-slot]",
        );
      const isBootScreen = (el: Element) => !!el.closest("#app-loading");
      const pathOf = (el: Element): string => {
        const parts: string[] = [];
        for (let node: Element | null = el; node; node = node.parentElement) {
          const siblings = node.parentElement
            ? Array.from(node.parentElement.children).filter(
                (s) =>
                  s.tagName === node!.tagName && !isPlug(s) && !isBootScreen(s),
              )
            : [node];
          parts.unshift(`${node.tagName}:${siblings.indexOf(node)}`);
        }
        return parts.join(">");
      };
      const styles: Record<string, string> = {};
      for (const el of Array.from(document.body.querySelectorAll("*"))) {
        if (isPlug(el) || isBootScreen(el)) continue;
        if (["SCRIPT", "STYLE", "LINK", "NOSCRIPT"].includes(el.tagName))
          continue;
        const computed = getComputedStyle(el);
        styles[pathOf(el)] = props
          .map((p) => `${p}=${computed.getPropertyValue(p)}`)
          .join(";");
      }
      const root = getComputedStyle(document.documentElement);
      const rootVars = Object.fromEntries(
        vars.map((v) => [v, root.getPropertyValue(v).trim()]),
      );
      return { styles, rootVars };
    },
    { props: STYLE_PROPS, vars: ROOT_VARIABLES },
  );
}

type Snapshot = Awaited<ReturnType<typeof hostStyleSnapshot>>;

async function snapshotLogin(page: Page, plug: boolean): Promise<Snapshot> {
  await page.unrouteAll();
  if (!plug) await page.route(`${PLUG_ORIGIN}/**`, (route) => route.abort());
  await page.goto("/login");
  await page.waitForLoadState("networkidle");
  await expect(page.locator("#app-loading")).toHaveCount(0);
  if (plug) {
    await expect(ssoButton(page)).toBeVisible();
    // Measure style leakage only, not the card getting taller.
    await page.addStyleTag({
      content: ".care-auth-fe { display: none !important; }",
    });
  } else {
    await expect(ssoButton(page)).toHaveCount(0);
  }
  await page.waitForTimeout(500);
  return hostStyleSnapshot(page);
}

test("the plug does not change any host styling", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1000 });
  const without = await snapshotLogin(page, false);
  const withPlug = await snapshotLogin(page, true);
  expect(Object.keys(without.styles).length).toBeGreaterThan(20);
  expect(withPlug.rootVars).toEqual(without.rootVars);
  const changed = Object.keys(without.styles).filter(
    (path) => withPlug.styles[path] !== without.styles[path],
  );
  expect(changed, "host elements whose styles changed").toEqual([]);
  expect(Object.keys(withPlug.styles).sort()).toEqual(
    Object.keys(without.styles).sort(),
  );
});
