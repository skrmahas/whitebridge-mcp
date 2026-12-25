import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createWhiteBridgeMcpServer } from "../src/server.js";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

describe("MCP server over in-memory transport (stdio-compatible)", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  async function setup(options: { apiKey?: string; fetchImpl?: typeof fetch } = {}) {
    const server = createWhiteBridgeMcpServer({
      apiKey: options.apiKey,
      baseUrl: "https://api.whitebridge.ai",
      fetchImpl: options.fetchImpl
    });
    const client = new Client({ name: "test-client", version: "1.0.0" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    cleanups.push(async () => {
      await client.close();
      await server.close();
    });

    return { client, server };
  }

  it("initializes and lists all 7 documented tools even without API key", async () => {
    const { client } = await setup();
    const result = await client.listTools();
    const names = result.tools.map((t) => t.name).sort();

    expect(names).toEqual([
      "create_lookup",
      "download_lookup_pdf",
      "get_current_user",
      "get_lookup",
      "get_lookup_datasources",
      "get_lookup_history",
      "search_candidates"
    ]);

    const byName = new Map(result.tools.map((t) => [t.name, t]));
    expect(byName.get("get_current_user")?.annotations?.readOnlyHint).toBe(true);
    expect(byName.get("search_candidates")?.annotations?.openWorldHint).toBe(true);
    expect(byName.get("create_lookup")?.annotations?.readOnlyHint).toBe(false);
    expect(byName.get("create_lookup")?.annotations?.idempotentHint).toBe(false);
    expect(byName.get("get_lookup")?.annotations?.readOnlyHint).toBe(true);
    expect(byName.get("get_lookup_datasources")?.annotations?.readOnlyHint).toBe(true);
    expect(byName.get("download_lookup_pdf")?.annotations?.readOnlyHint).toBe(true);
    expect(byName.get("get_lookup_history")?.annotations?.readOnlyHint).toBe(true);
  });

  it("returns structured MISSING_API_KEY error when calling tools without key", async () => {
    const { client } = await setup();
    const res = await client.callTool({ name: "get_current_user", arguments: {} });
    expect(res.isError).toBe(true);
    const payload = JSON.parse((res.content as Array<{ text: string }>)[0]!.text);
    expect(payload.error.code).toBe("MISSING_API_KEY");
  });

  it("executes all 7 tools accurately with mocked upstream API", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = new URL(String(input));
      if (url.pathname === "/users/me") {
        return jsonResponse({
          uid: "u1",
          email: "alice@example.com",
          displayName: "Alice",
          photoURL: null,
          createdAt: "2024-01-01T00:00:00Z",
          credits: 42
        });
      }
      if (url.pathname === "/search") {
        return jsonResponse({
          results: [
            {
              fullName: "Joe Doe",
              url: "https://www.linkedin.com/in/joe-doe",
              fragments: ["Engineer"]
            }
          ],
          status: "success"
        });
      }
      if (url.pathname === "/lookups") {
        return jsonResponse({ lookupId: "lookup-1" });
      }
      if (url.pathname === "/lookups/lookup-1") {
        return jsonResponse({
          lookupId: "lookup-1",
          sections: ["overview"],
          status: "success",
          startedAt: "2025-01-01T00:00:00Z"
        });
      }
      if (url.pathname === "/lookups/lookup-1/datasources") {
        return jsonResponse([
          { lookupId: "lookup-1", date: null, source: "https://example.com", data: "raw" }
        ]);
      }
      if (url.pathname === "/lookups/lookup-1/pdf") {
        return jsonResponse({ url: "https://storage.example.com/lookup-1.pdf" });
      }
      if (url.pathname === "/history") {
        return jsonResponse([
          {
            lookupId: "lookup-1",
            date: "2025-01-01T00:00:00Z",
            fullName: "Joe Doe",
            location: "NYC",
            avatarUrl: "https://example.com/avatar.jpg",
            candidateId: null,
            preview: true
          }
        ]);
      }
      return jsonResponse({ success: false, error: "unexpected" }, 500);
    });

    const { client } = await setup({ apiKey: "wb_secret_stdio", fetchImpl: fetchMock });

    const parseText = (res: { isError?: unknown; content?: unknown; [key: string]: unknown }) => {
      expect(res.isError).toBeFalsy();
      return JSON.parse((res.content as Array<{ text: string }>)[0]!.text);
    };

    expect(parseText(await client.callTool({ name: "get_current_user", arguments: {} })).credits).toBe(42);
    expect(
      parseText(
        await client.callTool({
          name: "search_candidates",
          arguments: { query: "Joe Doe", type: "linkedin" }
        })
      ).results[0].fullName
    ).toBe("Joe Doe");
    expect(
      parseText(
        await client.callTool({
          name: "create_lookup",
          arguments: {
            candidate: {
              fullName: "Joe Doe",
              sources: ["https://www.linkedin.com/in/joe-doe"]
            },
            sections: ["overview", "career"],
            preview: true
          }
        })
      ).lookupId
    ).toBe("lookup-1");
    expect(
      parseText(await client.callTool({ name: "get_lookup", arguments: { lookupId: "lookup-1" } })).status
    ).toBe("success");
    expect(
      parseText(
        await client.callTool({ name: "get_lookup_datasources", arguments: { lookupId: "lookup-1" } })
      )[0].source
    ).toBe("https://example.com");
    expect(
      parseText(
        await client.callTool({ name: "download_lookup_pdf", arguments: { lookupId: "lookup-1" } })
      ).url
    ).toBe("https://storage.example.com/lookup-1.pdf");
    expect(
      parseText(await client.callTool({ name: "get_lookup_history", arguments: {} }))[0].fullName
    ).toBe("Joe Doe");

    expect(fetchMock).toHaveBeenCalledTimes(7);
  });

  it("rejects create_lookup when neither or both candidate and candidateId are given", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const { client } = await setup({ apiKey: "wb_secret_stdio", fetchImpl: fetchMock });

    const neither = await client.callTool({
      name: "create_lookup",
      arguments: { sections: ["overview"] }
    });
    expect(neither.isError).toBe(true);
    expect(JSON.parse((neither.content as Array<{ text: string }>)[0]!.text).error.code).toBe(
      "BAD_REQUEST"
    );

    const both = await client.callTool({
      name: "create_lookup",
      arguments: {
        candidateId: "legacy-id",
        candidate: { fullName: "Joe Doe", sources: ["https://linkedin.com/in/joe"] },
        sections: ["overview"]
      }
    });
    expect(both.isError).toBe(true);
    expect(JSON.parse((both.content as Array<{ text: string }>)[0]!.text).error.code).toBe(
      "BAD_REQUEST"
    );

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects lookupId containing path traversal / slashes", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const { client } = await setup({ apiKey: "wb_secret_stdio", fetchImpl: fetchMock });

    const res = await client.callTool({
      name: "get_lookup",
      arguments: { lookupId: "../users/me" }
    });
    expect(res.isError).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
