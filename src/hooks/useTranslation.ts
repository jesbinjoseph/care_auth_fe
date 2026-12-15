import { getI18n, useTranslation as useTranslationBase } from "react-i18next";

import en from "../../public/locale/en.json";

export const I18N_NAMESPACE = "care_auth_fe";

/**
 * care_fe loads a plugin's strings from `<origin of meta.url>/locale/<lng>.json`,
 * dropping any path. A plug served under a path on the host's own origin
 * (e.g. /mfe-plugs/care_auth_fe/) would get care_fe's file instead and
 * show raw keys. So the strings also ship in the bundle and are added to the
 * host's i18next instance, without overwriting anything loaded from the URL.
 */
const BUNDLED_STRINGS: Record<string, Record<string, string>> = { en };

let registered = false;

function registerBundledStrings() {
  if (registered) return;
  const i18n = getI18n();
  if (!i18n) return;
  for (const [language, strings] of Object.entries(BUNDLED_STRINGS)) {
    i18n.addResourceBundle(language, I18N_NAMESPACE, strings, true, false);
  }
  registered = true;
}

export const useTranslation = () => {
  registerBundledStrings();
  return useTranslationBase(I18N_NAMESPACE);
};

/** For code outside React (the login buttons). */
export function translate(key: string, options?: Record<string, unknown>) {
  registerBundledStrings();
  const i18n = getI18n();
  return i18n ? i18n.t(key, { ns: I18N_NAMESPACE, ...options }) : key;
}
