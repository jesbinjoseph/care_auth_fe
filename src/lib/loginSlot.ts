/**
 * "Sign in with <provider>" buttons under the staff sign-in form.
 *
 * Plain DOM, not React: the login page has no plugin slot, and this plug
 * doesn't override a host component (care_fe applies one override per
 * component, and care_passkeys_fe already overrides Login). Rendering React
 * here would need a second root from a bundled react-dom/client, which loads
 * its own React through CommonJS and breaks hooks (React error #321).
 */
import { getI18n } from "react-i18next";

import { translate as t } from "@/hooks/useTranslation";
import { ApiError, ssoApi } from "@/lib/api";
import { ssoReturn } from "@/lib/ssoReturn";
import type { SsoProvider } from "@/types";

const ROOT_CLASS = "care-auth-fe";
const SLOT_ATTR = "data-care-auth-slot";
// care_passkeys_fe keeps its button in this node right after the same form.
const PASSKEY_SLOT = "[data-care-passkeys-slot]";

/** Error codes the backend puts in #sso_error, plus the plug's own. */
const KNOWN_ERRORS = new Set([
  "cancelled",
  "expired",
  "no_account",
  "email_not_verified",
  "account_already_linked",
  "busy",
  "too_many_attempts",
  "unavailable",
]);

// lucide "log-in", as markup so no renderer is needed.
const LOG_IN_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" ' +
  'stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
  'stroke-linejoin="round" aria-hidden="true"><path d="m10 17 5-5-5-5"/>' +
  '<path d="M15 12H3"/><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/></svg>';
const SPINNER_ICON =
  '<svg class="cau-spinner" xmlns="http://www.w3.org/2000/svg" ' +
  'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>';

/** The staff sign-in form; absent on the patient tab and forgot-password. */
const staffForm = () =>
  document.getElementById("password")?.closest("form") ?? null;

let providers: SsoProvider[] = [];
let starting: string | null = null;
let startError: string | null = null;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function render(slot: HTMLElement) {
  slot.replaceChildren();
  if (!providers.length) return;

  const returned = ssoReturn.getSnapshot();
  const signingIn = returned.status === "signing_in";

  const root = el("div", `${ROOT_CLASS} cau-login`);
  root.dataset.testid = "sso-login";
  root.append(el("div", "cau-divider", t("or")));

  for (const provider of providers) {
    const loading = starting === provider.slug;
    const button = el("button", "cau-btn cau-btn--outline cau-btn--block");
    button.type = "button";
    button.dataset.testid = "sso-sign-in";
    button.disabled = !!starting || signingIn;
    if (loading) button.setAttribute("aria-busy", "true");
    button.innerHTML = loading ? SPINNER_ICON : LOG_IN_ICON;
    button.append(t("sign_in_with", { name: provider.name }));
    button.addEventListener("click", () => start(slot, provider));
    root.append(button);
  }

  if (signingIn) {
    const status = el("p", "cau-note", t("signing_in"));
    status.setAttribute("role", "status");
    root.append(status);
  }

  let message = startError;
  if (!message && returned.status === "error") {
    const code = KNOWN_ERRORS.has(returned.code) ? returned.code : "failed";
    message = t(`error_${code}`);
  }
  if (message) {
    const alert = el("p", "cau-error", message);
    alert.setAttribute("role", "alert");
    root.append(alert);
  }

  slot.append(root);
}

async function start(slot: HTMLElement, provider: SsoProvider) {
  starting = provider.slug;
  startError = null;
  ssoReturn.clear();
  render(slot);
  try {
    const redirect =
      new URLSearchParams(window.location.search).get("redirect") ?? undefined;
    const { authorization_url } = await ssoApi.start({
      provider: provider.slug,
      redirect,
    });
    window.location.assign(authorization_url);
  } catch (e) {
    starting = null;
    startError = t(
      e instanceof ApiError && e.status === 429
        ? "error_too_many_attempts"
        : "error_unavailable",
    );
    render(slot);
  }
}

/**
 * care_fe's login layout gives its content column a minimum height but lets
 * it shrink as a flex item of <main>. When the card grows past that, the
 * column overflows onto the footer instead of letting <main> scroll, and the
 * footer link ends up over the buttons below the form. While the buttons are
 * on the page, keep that column from shrinking. While the content fits this
 * changes nothing; the previous inline value is put back when they leave.
 */
let grownColumn: { element: HTMLElement; previous: string } | null = null;

function keepColumnFromShrinking(form: HTMLElement) {
  let column: HTMLElement | null = form;
  while (column && column.parentElement?.tagName !== "MAIN") {
    column = column.parentElement;
  }
  if (grownColumn?.element === column) return;
  releaseColumn();
  if (!column) return;
  grownColumn = { element: column, previous: column.style.flexShrink };
  column.style.flexShrink = "0";
}

function releaseColumn() {
  if (!grownColumn) return;
  grownColumn.element.style.flexShrink = grownColumn.previous;
  grownColumn = null;
}

let started = false;

/**
 * Keeps the buttons directly after the staff sign-in form, or after
 * care_passkeys_fe's button when that is there, so both show. The node is
 * `display: contents`, adds no box of its own, and is detached whenever the
 * form isn't shown.
 */
export function mountLoginButtons() {
  if (started) return;
  started = true;

  const slot = document.createElement("div");
  slot.setAttribute(SLOT_ATTR, "");
  slot.style.display = "contents";

  const place = () => {
    const form = staffForm();
    if (!form) {
      slot.remove();
      releaseColumn();
      return;
    }
    if (providers.length) keepColumnFromShrinking(form);
    const next = form.nextElementSibling;
    const anchor = next?.matches(PASSKEY_SLOT) ? next : form;
    if (anchor.nextElementSibling !== slot) {
      anchor.after(slot);
      // A flex/grid parent already spaces its children; don't add ours.
      const parent = form.parentElement;
      const gap = parent ? getComputedStyle(parent).rowGap : "";
      slot.toggleAttribute(
        "data-gapped",
        !!gap && gap !== "normal" && gap !== "0px",
      );
    }
  };

  ssoReturn.subscribe(() => render(slot));
  // The login page has a language picker.
  getI18n()?.on("languageChanged", () => render(slot));
  ssoApi
    .providers()
    .then((list) => {
      providers = list;
      render(slot);
      place();
    })
    .catch(() => {
      // No buttons: the login page stays stock.
    });

  place();
  new MutationObserver(place).observe(document.body, {
    childList: true,
    subtree: true,
  });
}
