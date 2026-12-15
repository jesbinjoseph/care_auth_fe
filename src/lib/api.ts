import type { LoginResponse, SsoIdentity, SsoProvider } from "@/types";

declare global {
  interface Window {
    CARE_API_URL?: string;
  }
}

const BASE_PATH = "/api/care_auth";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

type RequestOptions = {
  method?: "GET" | "POST" | "DELETE";
  body?: unknown;
  // The sign-in endpoints are public and must not send a stale token.
  authenticated?: boolean;
};

const errorMessage = (data: unknown): string | undefined => {
  if (!data || typeof data !== "object") return undefined;
  const { errors, detail } = data as {
    errors?: { msg?: unknown }[];
    detail?: unknown;
  };
  const msg = errors?.[0]?.msg ?? detail;
  return typeof msg === "string" ? msg : undefined;
};

async function request<T>(
  path: string,
  { method = "GET", body, authenticated = true }: RequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (authenticated) {
    headers.Authorization = `Bearer ${localStorage.getItem("care_access_token")}`;
  }

  const res = await fetch(`${window.CARE_API_URL ?? ""}${BASE_PATH}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(errorMessage(data) ?? res.statusText, res.status);
  }
  return data as T;
}

export const ssoApi = {
  providers: () =>
    request<SsoProvider[]>("/sso/providers/", { authenticated: false }),

  start: (body: { provider: string; redirect?: string }) =>
    request<{ authorization_url: string }>("/sso/start/", {
      method: "POST",
      body,
      authenticated: false,
    }),

  exchange: (ticket: string) =>
    request<LoginResponse>("/sso/exchange/", {
      method: "POST",
      body: { ticket },
      authenticated: false,
    }),

  identities: () => request<SsoIdentity[]>("/identities/"),

  unlink: (id: string) =>
    request<null>(`/identities/${id}/`, { method: "DELETE" }),
};
