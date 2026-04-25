import {
  ApiError,
  StartRoundResponse,
  StatusResponse,
  TransactionsResponse,
  EvaluateResponse,
  AdaptResponse,
  RoundsListResponse,
  LogsResponse,
  HealthResponse,
} from "./types";

const DEFAULT_LOCAL_BASE_URL = "http://127.0.0.1:3000";
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

export function getBaseUrl(): string {
  const env = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (env) {
    return env.replace(/\/$/, "");
  }

  if (
    typeof window !== "undefined" &&
    LOCAL_HOSTS.has(window.location.hostname)
  ) {
    return DEFAULT_LOCAL_BASE_URL;
  }

  // In AWS production we serve the static site and API through the same
  // CloudFront distribution, so relative paths avoid hardcoding the API URL.
  return "";
}

interface CallOpts {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
}

async function callApi<T>(path: string, opts: CallOpts = {}): Promise<T> {
  const url = `${getBaseUrl()}${path}`;
  const init: RequestInit = {
    method: opts.method ?? "GET",
    headers: { "Content-Type": "application/json" },
    signal: opts.signal,
  };
  if (opts.body !== undefined) {
    init.body = JSON.stringify(opts.body);
  }

  let resp: Response;
  try {
    resp = await fetch(url, init);
  } catch (err) {
    throw new ApiError(
      `Network error: ${err instanceof Error ? err.message : String(err)}`,
      0,
      "NETWORK_ERROR"
    );
  }

  const text = await resp.text();
  const ct = resp.headers.get("content-type") ?? "";
  const data = text
    ? ct.includes("application/json")
      ? JSON.parse(text)
      : { raw: text }
    : null;

  if (!resp.ok) {
    const code = data?.code ?? "HTTP_ERROR";
    const message =
      code === "AWS_CREDENTIALS_EXPIRED"
        ? `${data.error}\n\nRun "aws sso login --sso-session Finte" then restart the backend.`
        : data?.error ?? `HTTP ${resp.status}`;
    throw new ApiError(message, resp.status, code);
  }

  return data as T;
}

export const api = {
  health: () => callApi<HealthResponse>("/health"),
  startRound: () =>
    callApi<StartRoundResponse>("/api/round/start", { method: "POST" }),
  getStatus: (roundId: string) =>
    callApi<StatusResponse>(`/api/round/${roundId}/status`),
  generateTransactions: (roundId: string) =>
    callApi<TransactionsResponse>(`/api/round/${roundId}/transactions`, {
      method: "POST",
    }),
  evaluate: (roundId: string) =>
    callApi<EvaluateResponse>(`/api/round/${roundId}/evaluate`, {
      method: "POST",
    }),
  adapt: (roundId: string) =>
    callApi<AdaptResponse>(`/api/round/${roundId}/adapt`, { method: "POST" }),
  listRounds: () => callApi<RoundsListResponse>("/api/rounds"),
  getLogs: (roundId: string) =>
    callApi<LogsResponse>(`/api/rounds/${roundId}/logs`),
};
