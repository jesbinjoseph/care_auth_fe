/**
 * Coming back from the provider: the backend redirects to
 * /login#sso_ticket=… (or #sso_error=…). The fragment is read once when the
 * plug loads, removed from the URL at once, and the ticket is exchanged for
 * CARE tokens.
 */
import { ApiError, ssoApi } from "@/lib/api";
import { completeLogin } from "@/lib/session";

export type SsoReturnState =
  | { status: "idle" }
  | { status: "signing_in" }
  | { status: "error"; code: string };

let state: SsoReturnState = { status: "idle" };
const listeners = new Set<() => void>();

const setState = (next: SsoReturnState) => {
  state = next;
  listeners.forEach((listener) => listener());
};

export const ssoReturn = {
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  getSnapshot: () => state,
  clear: () => setState({ status: "idle" }),
};

export function handleSsoReturn() {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const ticket = params.get("sso_ticket");
  const error = params.get("sso_error");
  if (!ticket && !error) return;

  // The ticket must not stay in the address bar, history or a bookmark.
  window.history.replaceState(
    window.history.state,
    "",
    window.location.pathname + window.location.search,
  );

  if (!ticket) {
    setState({ status: "error", code: error ?? "failed" });
    return;
  }
  setState({ status: "signing_in" });
  ssoApi
    .exchange(ticket)
    .then(completeLogin)
    .catch((e: unknown) =>
      setState({
        status: "error",
        code:
          e instanceof ApiError && e.status === 429
            ? "too_many_attempts"
            : "failed",
      }),
    );
}
