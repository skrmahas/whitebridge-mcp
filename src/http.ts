import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import {
  DEFAULT_BASE_URL,
  DEFAULT_HEALTH_PATH,
  DEFAULT_HTTP_HOST,
  DEFAULT_HTTP_PORT,
  DEFAULT_MCP_PATH,
  DEFAULT_TIMEOUT_MS,
  PACKAGE_NAME,
  SERVER_NAME,
  SERVER_VERSION
} from "./config.js";
import { createWhiteBridgeMcpServer } from "./server.js";

const MAX_BODY_BYTES = 1024 * 1024; // 1 MiB

export interface HttpServerOptions {
  host?: string;
  port?: number;
  apiKey?: string;
  baseUrl?: string;
  timeoutMs?: number;
  mcpPath?: string;
  healthPath?: string;
  fetchImpl?: typeof fetch;
}

export interface RunningHttpServer {
  server: Server;
  host: string;
  port: number;
  url: string;
  mcpUrl: string;
  healthUrl: string;
  close: () => Promise<void>;
}

function setCorsHeaders(res: ServerResponse): void {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version, Authorization, X-API-Key"
  );
  res.setHeader("Access-Control-Expose-Headers", "Mcp-Session-Id");
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  if (res.headersSent) {
    return;
  }
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body)
  });
  res.end(body);
}

function extractInboundApiKey(req: IncomingMessage, fallbackApiKey?: string): string | undefined {
  const xApiKey = req.headers["x-api-key"];
  if (typeof xApiKey === "string" && xApiKey.trim()) {
    return xApiKey.trim();
  }
  if (Array.isArray(xApiKey) && xApiKey[0]?.trim()) {
    return xApiKey[0].trim();
  }

  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string") {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (match?.[1]?.trim()) {
      return match[1].trim();
    }
  }

  return fallbackApiKey;
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buffer.length;
    if (totalBytes > MAX_BODY_BYTES) {
      throw new Error("BODY_TOO_LARGE");
    }
    chunks.push(buffer);
  }

  if (chunks.length === 0) {
    return undefined;
  }

  const text = Buffer.concat(chunks).toString("utf8").trim();
  if (!text) {
    return undefined;
  }

  return JSON.parse(text) as unknown;
}

export function createHttpServer(options: HttpServerOptions = {}): Server {
  const baseUrl = options.baseUrl ?? DEFAULT_BASE_URL;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const mcpPath = options.mcpPath ?? DEFAULT_MCP_PATH;
  const healthPath = options.healthPath ?? DEFAULT_HEALTH_PATH;

  return createServer(async (req, res) => {
    setCorsHeaders(res);

    const method = req.method ?? "GET";
    const parsedUrl = new URL(req.url ?? "/", "http://localhost");
    const pathname = parsedUrl.pathname;

    if (method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    if (pathname === healthPath) {
      if (method !== "GET" && method !== "HEAD") {
        res.setHeader("Allow", "GET, HEAD, OPTIONS");
        sendJson(res, 405, { error: "Method not allowed" });
        return;
      }
      if (method === "HEAD") {
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end();
        return;
      }
      sendJson(res, 200, {
        status: "ok",
        service: PACKAGE_NAME,
        name: SERVER_NAME,
        version: SERVER_VERSION,
        transport: "streamable-http",
        endpoints: {
          mcp: mcpPath,
          health: healthPath
        }
      });
      return;
    }

    if (pathname !== mcpPath) {
      sendJson(res, 404, {
        error: "Not found",
        endpoints: {
          mcp: mcpPath,
          health: healthPath
        }
      });
      return;
    }

    if (method !== "POST") {
      res.setHeader("Allow", "POST, OPTIONS");
      sendJson(res, 405, {
        jsonrpc: "2.0",
        error: {
          code: -32000,
          message: "Method not allowed. Use POST for stateless Streamable HTTP MCP requests."
        },
        id: null
      });
      return;
    }

    let parsedBody: unknown;
    try {
      parsedBody = await readJsonBody(req);
    } catch (error) {
      const tooLarge = error instanceof Error && error.message === "BODY_TOO_LARGE";
      sendJson(res, tooLarge ? 413 : 400, {
        jsonrpc: "2.0",
        error: {
          code: -32700,
          message: tooLarge ? "Request body exceeds 1 MiB limit." : "Parse error: invalid JSON body."
        },
        id: null
      });
      return;
    }

    const apiKey = extractInboundApiKey(req, options.apiKey);
    const mcpServer = createWhiteBridgeMcpServer({
      apiKey,
      baseUrl,
      timeoutMs,
      fetchImpl: options.fetchImpl
    });

    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true
    });

    res.on("close", () => {
      void transport.close();
      void mcpServer.close();
    });

    try {
      await mcpServer.connect(transport);
      await transport.handleRequest(req, res, parsedBody);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Internal server error";
      console.error(`[${SERVER_NAME}] HTTP MCP error:`, message);
      if (!res.headersSent) {
        sendJson(res, 500, {
          jsonrpc: "2.0",
          error: {
            code: -32603,
            message: "Internal server error"
          },
          id: null
        });
      }
    }
  });
}

export async function startHttpServer(options: HttpServerOptions = {}): Promise<RunningHttpServer> {
  const host = options.host ?? DEFAULT_HTTP_HOST;
  const requestedPort = options.port ?? DEFAULT_HTTP_PORT;
  const mcpPath = options.mcpPath ?? DEFAULT_MCP_PATH;
  const healthPath = options.healthPath ?? DEFAULT_HEALTH_PATH;
  const server = createHttpServer(options);

  await new Promise<void>((resolve, reject) => {
    const onError = (error: Error) => {
      server.off("listening", onListening);
      reject(error);
    };
    const onListening = () => {
      server.off("error", onError);
      resolve();
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(requestedPort, host);
  });

  const address = server.address() as AddressInfo;
  const port = address.port;
  const displayHost = host === "0.0.0.0" || host === "::" ? "127.0.0.1" : host;
  const url = `http://${displayHost}:${port}`;

  return {
    server,
    host,
    port,
    url,
    mcpUrl: `${url}${mcpPath}`,
    healthUrl: `${url}${healthPath}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
          } else {
            resolve();
          }
        });
      })
  };
}
