#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  DEFAULT_BASE_URL,
  DEFAULT_HTTP_HOST,
  DEFAULT_HTTP_PORT,
  SERVER_NAME,
  SERVER_VERSION,
  loadConfigFromEnv,
  parseCliArgs
} from "./config.js";
import { startHttpServer } from "./http.js";
import { createWhiteBridgeMcpServer } from "./server.js";

function printHelp(): void {
  process.stderr.write(`
${SERVER_NAME} v${SERVER_VERSION}
Model Context Protocol (MCP) server for the WhiteBridge People Intelligence API.

Usage:
  whitebridge-mcp [options]

Options:
  --stdio             Run over stdio transport (default)
  --http              Run over Streamable HTTP transport (/mcp and /health)
  --port <number>     HTTP listen port (default: ${DEFAULT_HTTP_PORT}, env: PORT)
  --host <address>    HTTP listen host (default: ${DEFAULT_HTTP_HOST}, env: HOST)
  -v, --version       Print version and exit
  -h, --help          Print this help and exit

Environment variables:
  WHITEBRIDGE_API_KEY       API key from https://search.whitebridge.ai/integrations
                            (In --http mode, per-request X-API-Key or Authorization: Bearer
                            headers override this default.)
  WHITEBRIDGE_API_BASE_URL  Override API base URL (default: ${DEFAULT_BASE_URL})
  WHITEBRIDGE_TIMEOUT_MS    Request timeout in milliseconds (default: 30000)
`);
}

async function main(): Promise<void> {
  const cli = parseCliArgs(process.argv.slice(2));

  if (cli.version) {
    process.stdout.write(`${SERVER_VERSION}\n`);
    return;
  }

  if (cli.help) {
    printHelp();
    return;
  }

  const config = loadConfigFromEnv();

  if (cli.mode === "http") {
    const running = await startHttpServer({
      host: cli.host,
      port: cli.port,
      apiKey: config.apiKey,
      baseUrl: config.baseUrl,
      timeoutMs: config.timeoutMs
    });

    process.stderr.write(
      `[${SERVER_NAME}] Streamable HTTP server listening at ${running.mcpUrl} (health: ${running.healthUrl})\n`
    );

    const shutdown = async () => {
      process.stderr.write(`[${SERVER_NAME}] Shutting down...\n`);
      await running.close();
      process.exit(0);
    };

    process.once("SIGINT", () => void shutdown());
    process.once("SIGTERM", () => void shutdown());
    return;
  }

  if (!config.apiKey) {
    process.stderr.write(
      `[${SERVER_NAME}] Warning: WHITEBRIDGE_API_KEY is not set. Introspection (tools/list) will work, but tool calls will return MISSING_API_KEY.\n`
    );
  }

  const server = createWhiteBridgeMcpServer({
    apiKey: config.apiKey,
    baseUrl: config.baseUrl,
    timeoutMs: config.timeoutMs
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.stderr.write(`[${SERVER_NAME}] Connected over stdio.\n`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`[${SERVER_NAME}] Fatal error: ${message}\n`);
  process.exit(1);
});
