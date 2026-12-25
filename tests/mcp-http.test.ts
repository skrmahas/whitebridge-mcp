import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { startHttpServer, type RunningHttpServer } from "../src/http.js";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

describe("Streamable HTTP MCP server", () => {
  const servers: RunningHttpServer[] = [];
  const clients: Client[] = [];

  afterEach(async () => {
    while (clients.length > 0) {
      await clients.pop()!.close();
    }
    while (servers.length > 0) {
      await servers.pop()!.close();
    }
  });

  it("serves /health, rejects wrong paths (404) and non-POST /mcp (405)", async () => {
    const running = await startHttpServer({ port: 0, host: "127.0.0.1" });
    servers.push(running);

    const healthRes = await fetch(running.healthUrl);
    expect(healthRes.status).toBe(200);
    const healthJson = (await healthRes.json()) as Record<string, unknown>;
    expect(healthJson.status).toBe("ok");
    expect(healthJson.transport).toBe("streamable-http");

    const notFound = await fetch(`${running.url}/nope`);
    expect(notFound.status).toBe(404);

    const getMcp = await fetch(running.mcpUrl, { method: "GET" });
    expect(getMcp.status).toBe(405);
    expect(getMcp.headers.get("allow")).toContain("POST");

    const optionsMcp = await fetch(running.mcpUrl, { method: "OPTIONS" });
    expect(optionsMcp.status).toBe(204);
    expect(optionsMcp.headers.get("access-control-allow-headers")).toContain("X-API-Key");
    expect(optionsMcp.headers.get("access-control-allow-headers")).toContain("Authorization");
  });

  it("completes MCP handshake, tools/list, and tools/call with per-request X-API-Key and Bearer auth", async () => {
    const receivedKeys: string[] = [];
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (_url, init) => {
      const headers = init?.headers as Record<string, string>;
      receivedKeys.push(headers["X-API-Key"] ?? "");
      return jsonResponse({
        uid: "u_http",
        email: "http@example.com",
        displayName: "HTTP User",
        photoURL: null,
        createdAt: "2025-01-01T00:00:00Z",
        credits: 99
      });
    });

    const running = await startHttpServer({
      port: 0,
      host: "127.0.0.1",
      baseUrl: "https://api.whitebridge.ai",
      fetchImpl: fetchMock
    });
    servers.push(running);

    // Client 1: X-API-Key header
    const c1 = new Client({ name: "http-test-1", version: "1.0.0" });
    clients.push(c1);
    const t1 = new StreamableHTTPClientTransport(new URL(running.mcpUrl), {
      requestInit: { headers: { "X-API-Key": "key_from_x_api_key" } }
    });
    await c1.connect(t1);

    const list1 = await c1.listTools();
    expect(list1.tools).toHaveLength(7);

    const call1 = await c1.callTool({ name: "get_current_user", arguments: {} });
    expect(call1.isError).toBeFalsy();
    expect(JSON.parse((call1.content as Array<{ text: string }>)[0]!.text).credits).toBe(99);

    // Client 2: Authorization: Bearer header translated upstream to X-API-Key
    const c2 = new Client({ name: "http-test-2", version: "1.0.0" });
    clients.push(c2);
    const t2 = new StreamableHTTPClientTransport(new URL(running.mcpUrl), {
      requestInit: { headers: { Authorization: "Bearer key_from_bearer" } }
    });
    await c2.connect(t2);

    const call2 = await c2.callTool({ name: "get_current_user", arguments: {} });
    expect(call2.isError).toBeFalsy();

    expect(receivedKeys).toEqual(["key_from_x_api_key", "key_from_bearer"]);
  });

  it("handles invalid JSON body with 400 and missing API key with isError", async () => {
    const running = await startHttpServer({ port: 0, host: "127.0.0.1" });
    servers.push(running);

    const badJson = await fetch(running.mcpUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{not valid json"
    });
    expect(badJson.status).toBe(400);

    const c = new Client({ name: "http-nokey", version: "1.0.0" });
    clients.push(c);
    const t = new StreamableHTTPClientTransport(new URL(running.mcpUrl));
    await c.connect(t);

    const res = await c.callTool({ name: "get_lookup_history", arguments: {} });
    expect(res.isError).toBe(true);
    expect(JSON.parse((res.content as Array<{ text: string }>)[0]!.text).error.code).toBe(
      "MISSING_API_KEY"
    );
  });
});
