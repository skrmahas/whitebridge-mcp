import { describe, expect, it, vi } from "vitest";
import { WhiteBridgeApiError, WhiteBridgeClient } from "../src/client.js";
import { loadConfigFromEnv, normalizeBaseUrl, parseCliArgs, redactSecret } from "../src/config.js";

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
    ...init
  });
}

describe("config helpers", () => {
  it("normalizes trailing slashes and validates protocol", () => {
    expect(normalizeBaseUrl("https://api.whitebridge.ai///")).toBe("https://api.whitebridge.ai");
    expect(normalizeBaseUrl("http://127.0.0.1:4000/")).toBe("http://127.0.0.1:4000");
    expect(() => normalizeBaseUrl("ftp://api.whitebridge.ai")).toThrow(/unsupported protocol/i);
    expect(() => normalizeBaseUrl("not-a-url")).toThrow(/not a valid URL/i);
  });

  it("loads config from env with defaults", () => {
    const cfg = loadConfigFromEnv({});
    expect(cfg).toEqual({
      apiKey: undefined,
      baseUrl: "https://api.whitebridge.ai",
      timeoutMs: 30_000
    });
  });

  it("parses CLI flags accurately", () => {
    expect(parseCliArgs([])).toEqual({
      mode: "stdio",
      host: "127.0.0.1",
      port: 3100,
      help: false,
      version: false
    });
    expect(parseCliArgs(["--http", "--port", "4200", "--host=0.0.0.0"])).toEqual({
      mode: "http",
      host: "0.0.0.0",
      port: 4200,
      help: false,
      version: false
    });
    expect(() => parseCliArgs(["--port", "99999"])).toThrow(/Invalid port/i);
  });

  it("redacts secrets and auth headers/query params", () => {
    const secret = "wb_live_secret_12345";
    const text = `Failed with ${secret}, X-API-Key: abcdef, Authorization: Bearer tok123, https://x.test?key=qsecret`;
    const redacted = redactSecret(text, secret);
    expect(redacted).not.toContain(secret);
    expect(redacted).not.toContain("abcdef");
    expect(redacted).not.toContain("tok123");
    expect(redacted).not.toContain("qsecret");
    expect(redacted).toContain("[REDACTED]");
  });
});

describe("WhiteBridgeClient", () => {
  const apiKey = "wb_test_key_secret_987";

  it("sends GET /users/me with X-API-Key header and no query key", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse({
        uid: "uid_123",
        email: "dev@example.com",
        displayName: "Dev User",
        photoURL: null,
        createdAt: "2024-03-15T10:30:00Z",
        credits: 25
      })
    );

    const client = new WhiteBridgeClient({ apiKey, baseUrl: "https://api.whitebridge.ai/", fetchImpl: fetchMock });
    const user = await client.getCurrentUser();

    expect(user.credits).toBe(25);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.whitebridge.ai/users/me");
    expect(url).not.toContain("key=");
    expect(init?.method).toBe("GET");
    expect((init?.headers as Record<string, string>)["X-API-Key"]).toBe(apiKey);
    expect((init?.headers as Record<string, string>)["Authorization"]).toBeUndefined();
  });

  it("serializes GET /search query params including optional next cursor", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse({
        results: [
          {
            candidateId: "li-joe-doe",
            avatarUrl: null,
            fullName: "Joe Doe",
            url: "https://www.linkedin.com/in/joe-doe",
            fragments: ["Engineer"]
          }
        ],
        next: "cursor_2",
        status: "success"
      })
    );

    const client = new WhiteBridgeClient({ apiKey, fetchImpl: fetchMock });
    const res = await client.searchCandidates({ query: "Joe Doe", type: "linkedin", next: "cursor_1" });

    expect(res.next).toBe("cursor_2");
    const [url, init] = fetchMock.mock.calls[0]!;
    const parsed = new URL(url as string);
    expect(parsed.origin + parsed.pathname).toBe("https://api.whitebridge.ai/search");
    expect(parsed.searchParams.get("query")).toBe("Joe Doe");
    expect(parsed.searchParams.get("type")).toBe("linkedin");
    expect(parsed.searchParams.get("next")).toBe("cursor_1");
    expect(init?.method).toBe("GET");
  });

  it("sends POST /lookups with JSON Content-Type and body", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse({ lookupId: "lookup-abc-123" }, { status: 200 })
    );

    const client = new WhiteBridgeClient({ apiKey, fetchImpl: fetchMock });
    const payload = {
      candidate: {
        fullName: "Joe Doe",
        sources: ["https://www.linkedin.com/in/joe-doe"]
      },
      sections: ["overview", "career"] as const,
      preview: true,
      metadata: { source: "unit-test" }
    };
    const res = await client.createLookup({ ...payload, sections: [...payload.sections] });

    expect(res).toEqual({ lookupId: "lookup-abc-123" });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.whitebridge.ai/lookups");
    expect(init?.method).toBe("POST");
    expect((init?.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
    expect(JSON.parse(init?.body as string)).toEqual(payload);
  });

  it("encodes lookupId for get_lookup, datasources, pdf, and calls /history", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ lookupId: "id 1", sections: ["overview"], status: "success", startedAt: "2025-01-01T00:00:00Z" }))
      .mockResolvedValueOnce(jsonResponse([{ lookupId: "id 1", date: null, source: "https://example.com", data: "hello" }]))
      .mockResolvedValueOnce(jsonResponse({ url: "https://storage.example.com/report.pdf" }))
      .mockResolvedValueOnce(jsonResponse([{ lookupId: "h1", date: "2025-01-01T00:00:00Z", fullName: "Jane", location: null, avatarUrl: "https://example.com/a.png", candidateId: null, preview: false }]));

    const client = new WhiteBridgeClient({ apiKey, fetchImpl: fetchMock });
    await client.getLookup("id 1");
    await client.getLookupDatasources("id 1");
    await client.downloadLookupPdf("id 1");
    await client.getLookupHistory();

    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual([
      "https://api.whitebridge.ai/lookups/id%201",
      "https://api.whitebridge.ai/lookups/id%201/datasources",
      "https://api.whitebridge.ai/lookups/id%201/pdf",
      "https://api.whitebridge.ai/history"
    ]);
  });

  it("fails cleanly when API key is missing", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const client = new WhiteBridgeClient({ fetchImpl: fetchMock });
    await expect(client.getCurrentUser()).rejects.toMatchObject({
      code: "MISSING_API_KEY",
      retryable: false
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps 401 error and redacts leaked API key from response body", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse({ success: false, error: `Invalid API key: ${apiKey}` }, { status: 401 })
    );

    const client = new WhiteBridgeClient({ apiKey, fetchImpl: fetchMock });
    try {
      await client.getCurrentUser();
      expect.unreachable("Should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(WhiteBridgeApiError);
      const apiErr = err as WhiteBridgeApiError;
      expect(apiErr.code).toBe("UNAUTHORIZED");
      expect(apiErr.status).toBe(401);
      expect(apiErr.retryable).toBe(false);
      expect(apiErr.message).not.toContain(apiKey);
      expect(apiErr.message).toContain("[REDACTED]");
    }
  });

  it("maps 403, 404, 429 (message field + Retry-After), and 500 errors", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ success: false, error: "Forbidden plan" }, { status: 403 }))
      .mockResolvedValueOnce(jsonResponse({ success: false, error: "Lookup missing" }, { status: 404 }))
      .mockResolvedValueOnce(
        jsonResponse(
          { success: false, message: "Rate limit exceeded." },
          { status: 429, headers: { "Retry-After": "120" } }
        )
      )
      .mockResolvedValueOnce(new Response("Internal boom", { status: 500 }));

    const client = new WhiteBridgeClient({ apiKey, fetchImpl: fetchMock });

    await expect(client.getCurrentUser()).rejects.toMatchObject({
      code: "FORBIDDEN",
      status: 403,
      retryable: false
    });
    await expect(client.getLookup("missing")).rejects.toMatchObject({
      code: "NOT_FOUND",
      status: 404,
      retryable: false
    });
    await expect(client.searchCandidates({ query: "a", type: "x" })).rejects.toMatchObject({
      code: "RATE_LIMITED",
      status: 429,
      retryable: true,
      retryAfter: "120",
      message: "Rate limit exceeded."
    });
    await expect(client.getLookupHistory()).rejects.toMatchObject({
      code: "SERVER_ERROR",
      status: 500,
      retryable: true,
      message: "Internal boom"
    });
  });

  it("maps network failure and redacts secret from thrown error", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValueOnce(
      new TypeError(`fetch failed for key=${apiKey}`)
    );

    const client = new WhiteBridgeClient({ apiKey, fetchImpl: fetchMock });
    try {
      await client.getCurrentUser();
      expect.unreachable("Should have thrown");
    } catch (err) {
      const apiErr = err as WhiteBridgeApiError;
      expect(apiErr.code).toBe("NETWORK_ERROR");
      expect(apiErr.retryable).toBe(true);
      expect(apiErr.message).not.toContain(apiKey);
      expect(apiErr.message).toContain("[REDACTED]");
    }
  });
});
