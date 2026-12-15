/**
 * Finishes a passkey sign-in the way care_fe 3.1 finishes a password one
 * (Login's handleSubmit + AuthUserProvider's signIn onSuccess).
 *
 * The auth context gives plugins no hook for this, and AuthUserProvider only
 * reads tokens when it mounts, so this writes them and reloads the page. The
 * reload also drops everything the previous session held in memory.
 *
 * Every key below comes from care_fe 3.1; if core renames one, update it here.
 */
import type { LoginResponse } from "@/types";

const ACCESS_TOKEN = "care_access_token";
const REFRESH_TOKEN = "care_refresh_token";
const MFA_TEMP_TOKEN = "mfa_temp_token";

/** ViewCache.invalidateAll() */
const VIEW_CACHE_KEYS = ["users", "resource", "appointments"];

/** FiltersCache, payment location and queue practitioner caches. */
const SESSION_CACHE_PREFIXES = [
  "filters--",
  "payment_reconcilation_location_cache--",
  "care_queue_practitioner--",
];

/** clearQueryPersistenceCache(): the persister's default localStorage key. */
const QUERY_PERSISTENCE_KEY = "REACT_QUERY_OFFLINE_CACHE";

/** Questionnaire fill drafts: `care_qn_fill_draft--<userId>--…`. */
const FILL_DRAFT_PREFIX = "care_qn_fill_draft--";

const removeKeysWhere = (match: (key: string) => boolean) => {
  Object.keys(localStorage)
    .filter(match)
    .forEach((key) => localStorage.removeItem(key));
};

/** Shared ward PCs: never carry one user's cached views into the next session. */
export function clearSessionCaches() {
  VIEW_CACHE_KEYS.forEach((key) => localStorage.removeItem(key));
  removeKeysWhere((key) =>
    SESSION_CACHE_PREFIXES.some((prefix) => key.startsWith(prefix)),
  );
  localStorage.removeItem(QUERY_PERSISTENCE_KEY);
}

/**
 * clearOtherUsersFillDrafts(): keep only the signed-in user's own drafts.
 * Best effort, like core: a failed lookup must not block sign-in.
 */
async function clearOtherUsersDrafts(accessToken: string) {
  try {
    const res = await fetch(
      `${window.CARE_API_URL ?? ""}/api/v1/users/getcurrentuser/`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (!res.ok) return;
    const { id } = (await res.json()) as { id?: string };
    if (!id) return;
    removeKeysWhere((key) => {
      if (!key.startsWith(FILL_DRAFT_PREFIX)) return false;
      const userId = key.slice(FILL_DRAFT_PREFIX.length).split("--")[0];
      return !userId || userId !== id;
    });
  } catch {
    // ignore, as core does
  }
}

const getRedirectParam = () =>
  new URLSearchParams(window.location.search).get("redirect");

/** getRedirectOr(): only same-origin redirects, as pathname + search. */
export function getRedirectOr(fallback: string) {
  const url = getRedirectParam();
  if (url) {
    try {
      const redirect = new URL(url);
      if (redirect.origin === window.location.origin) {
        return redirect.pathname + redirect.search;
      }
    } catch {
      // invalid URL: fall through
    }
  }
  return fallback;
}

export async function completeLogin(data: LoginResponse) {
  clearSessionCaches();

  if ("temp_token" in data) {
    // Same hand-off to /2fa as core; Authenticate reads mfa_temp_token.
    localStorage.setItem(MFA_TEMP_TOKEN, data.temp_token);
    const redirect = getRedirectParam();
    window.location.replace(redirect ? `/2fa?redirect=${redirect}` : "/2fa");
    return;
  }

  localStorage.setItem(ACCESS_TOKEN, data.access);
  localStorage.setItem(REFRESH_TOKEN, data.refresh);
  await clearOtherUsersDrafts(data.access);
  window.location.replace(getRedirectOr("/"));
}
