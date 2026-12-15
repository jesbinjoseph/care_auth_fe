# care_auth_fe

Frontend plug for single sign-on in **CARE 3.1** (care_fe `develop`) through any OpenID Connect provider. It works with stock care_fe. It needs no care_fe code change and **no care_fe build setting**.

Requires the backend plug [`care_auth`](https://github.com/jesbinjoseph/care_auth), which holds the provider configuration.

| Where | What it does |
|---|---|
| Staff login page | A **Sign in with <provider>** button for each configured provider, directly after the staff sign-in form. It's hidden on the patient tab and on forgot-password. After the provider, it finishes the sign-in and follows `?redirect=`. Errors (no matching account, unverified email, cancelled, …) show under the buttons. |
| Own profile | A **Single sign-on** section listing the user's linked accounts, with unlink. It's hidden on deployments without providers. |

Works next to [`care_passkeys_fe`](https://github.com/jesbinjoseph/care_passkeys_fe): the SSO buttons go under the passkey button, sharing its "or" divider.

## Deployment

1. Configure providers in the backend plug (see its README).
2. **Host this plug's `dist/`** somewhere the frontend can load it, and add that host to the frontend's CSP (`script-src`, `style-src`).
3. **Enable it in Admin → Apps:**
   - slug: `care_auth_fe`
   - meta: `{"url": "https://<plug-host>/assets/remoteEntry.js", "name": "care_auth_fe"}`

## How it stays safe for the host

- **No override, no build setting.** care_fe applies only one override per component, and `care_passkeys_fe` already overrides `Login`. So this plug places its buttons itself, in a `display: contents` node kept directly after the staff form (`form:has(#password)`), or after the passkey plug's node when that's there.
- **Plain DOM on the login page.** The buttons are rendered without React. A second React root would need a bundled `react-dom/client`, which loads its own React through CommonJS and breaks hooks (React error #321). The profile section is React, rendered by the host through the `UserProfileSections` slot.
- **Styling:**
  - Every rule is scoped under `.care-auth-fe` or the plug's slot attribute, with no Tailwind output, `:root` variables or resets.
  - Colours and radius come from care_fe's theme tokens.
  - The e2e suite compares the computed styles of every host element with the plug blocked and enabled.
- **Failure isolation:** if the provider list can't be loaded, no buttons render and the login page stays stock.
- **The ticket never lingers.** The backend returns to `/login#sso_ticket=…`. The fragment is never sent to a server, and the plug removes it from the address bar before exchanging it.
- **Finishing sign-in:** `src/lib/session.ts` does what core's `signIn` does: it clears per-user caches, removes other users' questionnaire drafts, stores the tokens (or hands off to `/2fa`), and reloads to the same-origin `?redirect=`.
- **Translations ship in the bundle,** so they work even when the plug is hosted under a path on the host's origin (care_fe loads plugin locales from the origin only).

## The one host style it sets

care_fe `develop`'s login layout gives its content column a minimum height (`md:min-h-155`) but lets it shrink as a flex item of `<main>`. A taller card then overflows onto the footer instead of scrolling, and the "Third Party Software Licenses" link ends up over the buttons below the form, blocking clicks at sizes like 1280×768.

So, while its buttons are on the page, the plug sets `flex-shrink: 0` on that one column, the direct child of `<main>` that contains the form. While the content fits, nothing changes; when it doesn't, `<main>` scrolls as intended. The previous inline value is put back when the buttons leave the page, and with no providers configured the plug doesn't touch it. The e2e suite checks at 1280×720, 1280×768, 1366×768, 1280×800, 1440×900 and 390×844 that the button receives clicks and no host controls overlap. The same check fails without the fix.

## Develop

```bash
npm install
npm run build && npm run preview     # serves http://127.0.0.1:4232/assets/remoteEntry.js
npm run lint && npm run typecheck
```

Builds with **Vite 6**, with `build.modulePreload` off, like `care_passkeys_fe`.

## End-to-end tests

`e2e/sso.spec.ts` runs in Chromium against a local stack:
- an OpenID Connect provider with an interactive login form, e.g. `docker run -p 8090:8080 -e JSON_CONFIG='{"interactiveLogin":true}' ghcr.io/navikt/mock-oauth2-server:2.1.10` (issuer `http://localhost:8090/staff`);
- the care backend on `:9031` with `care_auth` configured for that provider, named "Mock SSO";
- care_fe on `:4031`, and this plug on `:4232`, enabled.

```bash
npm run test:e2e
```

The tests cover:
- sign-in through the provider following `?redirect=`, the linked account on the profile, and unlinking;
- an unknown account and an unverified email showing clear messages and no sign-in;
- a forged ticket;
- buttons following the staff form only;
- coexistence with the passkey plug;
- a failed provider list leaving the page stock;
- buttons clickable with no overlapping host controls at common laptop and phone sizes;
- host styling unchanged.
