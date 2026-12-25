import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WhiteBridgeClient, type WhiteBridgeClientOptions } from "./client.js";
import { SERVER_NAME, SERVER_VERSION } from "./config.js";
import { registerWhiteBridgeTools } from "./tools.js";

export interface CreateServerOptions extends WhiteBridgeClientOptions {
  client?: WhiteBridgeClient;
}

export function createWhiteBridgeMcpServer(options: CreateServerOptions = {}): McpServer {
  const client =
    options.client ??
    new WhiteBridgeClient({
      apiKey: options.apiKey,
      baseUrl: options.baseUrl,
      timeoutMs: options.timeoutMs,
      fetchImpl: options.fetchImpl
    });

  const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION
  });

  registerWhiteBridgeTools(server, client, options.apiKey);
  return server;
}
