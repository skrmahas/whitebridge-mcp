import { DEFAULT_BASE_URL, DEFAULT_TIMEOUT_MS, normalizeBaseUrl, redactSecret } from "./config.js";
import type {
  CreateLookupRequest,
  CreateLookupResponse,
  DownloadPdfResponse,
  HistoryItem,
  LookupDatasource,
  LookupResponse,
  SearchCandidatesResponse,
  SearchPlatform,
  UserProfile
} from "./types.js";

export type WhiteBridgeErrorCode =
  | "MISSING_API_KEY"
  | "BAD_REQUEST"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "RATE_LIMITED"
  | "SERVER_ERROR"
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "INVALID_RESPONSE";

export interface WhiteBridgeErrorPayload {
  code: WhiteBridgeErrorCode;
  status?: number;
  message: string;
  retryable: boolean;
  suggestion?: string;
  retryAfter?: string;
}

export class WhiteBridgeApiError extends Error {
  readonly code: WhiteBridgeErrorCode;
  readonly status?: number;
  readonly retryable: boolean;
  readonly suggestion?: string;
  readonly retryAfter?: string;

  constructor(payload: WhiteBridgeErrorPayload) {
    super(payload.message);
    this.name = "WhiteBridgeApiError";
    this.code = payload.code;
    this.status = payload.status;
    this.retryable = payload.retryable;
    this.suggestion = payload.suggestion;
    this.retryAfter = payload.retryAfter;
  }

  toJSON(): WhiteBridgeErrorPayload {
    const out: WhiteBridgeErrorPayload = {
      code: this.code,
      message: this.message,
      retryable: this.retryable
    };
    if (this.status !== undefined) {
      out.status = this.status;
    }
    if (this.suggestion !== undefined) {
      out.suggestion = this.suggestion;
    }
    if (this.retryAfter !== undefined) {
      out.retryAfter = this.retryAfter;
    }
    return out;
  }
}

export interface WhiteBridgeClientOptions {
  apiKey?: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface SearchCandidatesParams {
  query: string;
  type: SearchPlatform;
  next?: string;
}

function extractErrorMessage(bodyText: string): string | undefined {
  const trimmed = bodyText.trim();
  if (!trimmed) {
    return undefined;
  }
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    if (typeof parsed.error === "string" && parsed.error.trim()) {
      return parsed.error.trim();
    }
    if (typeof parsed.message === "string" && parsed.message.trim()) {
      return parsed.message.trim();
    }
  } catch {
    // Non-JSON response body; fall through to plain text.
  }
  return trimmed.length > 300 ? `${trimmed.slice(0, 300)}...` : trimmed;
}

function mapHttpError(
  status: number,
  bodyText: string,
  retryAfterHeader: string | null,
  apiKey?: string
): WhiteBridgeApiError {
  const rawMessage = extractErrorMessage(bodyText);
  const safeDetail = rawMessage ? redactSecret(rawMessage, apiKey) : undefined;
  const retryAfter = retryAfterHeader?.trim() || undefined;

  if (status === 400) {
    return new WhiteBridgeApiError({
      code: "BAD_REQUEST",
      status,
      message: safeDetail ?? "Bad request: missing or invalid parameters.",
      retryable: false,
      suggestion: "Verify required parameters and value formats against the tool schema."
    });
  }

  if (status === 401) {
    return new WhiteBridgeApiError({
      code: "UNAUTHORIZED",
      status,
      message: safeDetail ?? "Unauthorized: invalid or missing WhiteBridge API key.",
      retryable: false,
      suggestion:
        "Verify WHITEBRIDGE_API_KEY (or inbound X-API-Key / Authorization header in HTTP mode) at https://search.whitebridge.ai/integrations."
    });
  }

  if (status === 403) {
    return new WhiteBridgeApiError({
      code: "FORBIDDEN",
      status,
      message: safeDetail ?? "Forbidden: your API key does not have access to this resource.",
      retryable: false,
      suggestion: "Confirm your subscription plan and credits with get_current_user or contact support@whitebridge.ai."
    });
  }

  if (status === 404) {
    return new WhiteBridgeApiError({
      code: "NOT_FOUND",
      status,
      message: safeDetail ?? "Resource not found.",
      retryable: false,
      suggestion: "Verify the lookupId exists using get_lookup_history."
    });
  }

  if (status === 429) {
    return new WhiteBridgeApiError({
      code: "RATE_LIMITED",
      status,
      message: safeDetail ?? "Rate limit exceeded.",
      retryable: true,
      retryAfter,
      suggestion:
        "Back off exponentially and retry in the next hourly window (limits: create_lookup 20/hr, search_candidates 50/hr, other endpoints 100/hr)."
    });
  }

  if (status >= 500) {
    return new WhiteBridgeApiError({
      code: "SERVER_ERROR",
      status,
      message: safeDetail ?? `WhiteBridge API server error (HTTP ${status}).`,
      retryable: true,
      suggestion: "Retry after a short delay. If the error persists, contact support@whitebridge.ai."
    });
  }

  return new WhiteBridgeApiError({
    code: "BAD_REQUEST",
    status,
    message: safeDetail ?? `Unexpected HTTP status ${status}.`,
    retryable: false
  });
}

export class WhiteBridgeClient {
  private readonly apiKey?: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: WhiteBridgeClientOptions = {}) {
    this.apiKey = options.apiKey?.trim() || undefined;
    this.baseUrl = normalizeBaseUrl(options.baseUrl ?? DEFAULT_BASE_URL);
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
  }

  private requireApiKey(): string {
    if (!this.apiKey) {
      throw new WhiteBridgeApiError({
        code: "MISSING_API_KEY",
        message: "Missing WhiteBridge API key.",
        retryable: false,
        suggestion:
          "Set WHITEBRIDGE_API_KEY environment variable (stdio mode) or pass X-API-Key / Authorization: Bearer <key> header (Streamable HTTP mode)."
      });
    }
    return this.apiKey;
  }

  private async request<T>(
    method: "GET" | "POST",
    path: string,
    options: { query?: Record<string, string | undefined>; body?: unknown } = {}
  ): Promise<T> {
    const apiKey = this.requireApiKey();
    const url = new URL(`${this.baseUrl}${path}`);

    if (options.query) {
      for (const [key, value] of Object.entries(options.query)) {
        if (value !== undefined) {
          url.searchParams.set(key, value);
        }
      }
    }

    const headers: Record<string, string> = {
      Accept: "application/json",
      "X-API-Key": apiKey
    };

    const init: RequestInit = {
      method,
      headers,
      signal: AbortSignal.timeout(this.timeoutMs)
    };

    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(options.body);
    }

    let response: Response;
    try {
      response = await this.fetchImpl(url.toString(), init);
    } catch (error) {
      const isTimeout =
        error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
      const rawMessage = error instanceof Error ? error.message : String(error);
      const safeMessage = redactSecret(rawMessage, apiKey);

      if (isTimeout) {
        throw new WhiteBridgeApiError({
          code: "TIMEOUT",
          message: `WhiteBridge API request timed out after ${this.timeoutMs}ms.`,
          retryable: true,
          suggestion: "Retry the request or increase WHITEBRIDGE_TIMEOUT_MS."
        });
      }

      throw new WhiteBridgeApiError({
        code: "NETWORK_ERROR",
        message: `Network error calling WhiteBridge API: ${safeMessage}`,
        retryable: true,
        suggestion: "Check network connectivity and WHITEBRIDGE_API_BASE_URL."
      });
    }

    if (!response.ok) {
      let bodyText = "";
      try {
        bodyText = await response.text();
      } catch {
        // Ignore body read failure on error responses.
      }
      throw mapHttpError(response.status, bodyText, response.headers.get("retry-after"), apiKey);
    }

    if (response.status === 204) {
      return null as T;
    }

    const text = await response.text();
    if (!text.trim()) {
      return null as T;
    }

    try {
      return JSON.parse(text) as T;
    } catch {
      throw new WhiteBridgeApiError({
        code: "INVALID_RESPONSE",
        status: response.status,
        message: "WhiteBridge API returned invalid JSON.",
        retryable: false,
        suggestion: "Check WHITEBRIDGE_API_BASE_URL and verify upstream API availability."
      });
    }
  }

  /** GET /users/me */
  getCurrentUser(): Promise<UserProfile> {
    return this.request<UserProfile>("GET", "/users/me");
  }

  /** GET /search */
  searchCandidates(params: SearchCandidatesParams): Promise<SearchCandidatesResponse> {
    return this.request<SearchCandidatesResponse>("GET", "/search", {
      query: {
        query: params.query,
        type: params.type,
        next: params.next
      }
    });
  }

  /** POST /lookups */
  createLookup(payload: CreateLookupRequest): Promise<CreateLookupResponse> {
    return this.request<CreateLookupResponse>("POST", "/lookups", {
      body: payload
    });
  }

  /** GET /lookups/{lookupId} */
  getLookup(lookupId: string): Promise<LookupResponse> {
    return this.request<LookupResponse>("GET", `/lookups/${encodeURIComponent(lookupId)}`);
  }

  /** GET /lookups/{lookupId}/datasources */
  getLookupDatasources(lookupId: string): Promise<LookupDatasource[]> {
    return this.request<LookupDatasource[]>(
      "GET",
      `/lookups/${encodeURIComponent(lookupId)}/datasources`
    );
  }

  /** GET /lookups/{lookupId}/pdf */
  downloadLookupPdf(lookupId: string): Promise<DownloadPdfResponse> {
    return this.request<DownloadPdfResponse>(
      "GET",
      `/lookups/${encodeURIComponent(lookupId)}/pdf`
    );
  }

  /** GET /history */
  getLookupHistory(): Promise<HistoryItem[]> {
    return this.request<HistoryItem[]>("GET", "/history");
  }
}
