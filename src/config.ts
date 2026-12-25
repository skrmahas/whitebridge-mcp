export const PACKAGE_NAME = "@whitebridge-ai/mcp-server";
export const SERVER_NAME = "whitebridge-mcp";
export const SERVER_VERSION = "1.0.0";
export const DEFAULT_BASE_URL = "https://api.whitebridge.ai";
export const DEFAULT_TIMEOUT_MS = 30_000;
export const DEFAULT_HTTP_HOST = "127.0.0.1";
export const DEFAULT_HTTP_PORT = 3100;
export const DEFAULT_MCP_PATH = "/mcp";
export const DEFAULT_HEALTH_PATH = "/health";

export interface RuntimeConfig {
  apiKey?: string;
  baseUrl: string;
  timeoutMs: number;
}

export interface CliOptions {
  mode: "stdio" | "http";
  host: string;
  port: number;
  help: boolean;
  version: boolean;
}

export function normalizeBaseUrl(raw?: string): string {
  const value = (raw ?? DEFAULT_BASE_URL).trim();
  if (!value) {
    return DEFAULT_BASE_URL;
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`Invalid WHITEBRIDGE_API_BASE_URL: "${value}" is not a valid URL.`);
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(
      `Invalid WHITEBRIDGE_API_BASE_URL: unsupported protocol "${parsed.protocol}". Use https:// or http://.`
    );
  }

  return parsed.toString().replace(/\/+$/, "");
}

export function parseTimeoutMs(raw?: string): number {
  if (!raw || !raw.trim()) {
    return DEFAULT_TIMEOUT_MS;
  }
  const parsed = Number(raw.trim());
  if (!Number.isFinite(parsed) || parsed <= 0 || !Number.isInteger(parsed)) {
    throw new Error(
      `Invalid WHITEBRIDGE_TIMEOUT_MS: "${raw}". Must be a positive integer in milliseconds.`
    );
  }
  return parsed;
}

export function loadConfigFromEnv(env: NodeJS.ProcessEnv = process.env): RuntimeConfig {
  const apiKey = env.WHITEBRIDGE_API_KEY?.trim() || undefined;
  return {
    apiKey,
    baseUrl: normalizeBaseUrl(env.WHITEBRIDGE_API_BASE_URL),
    timeoutMs: parseTimeoutMs(env.WHITEBRIDGE_TIMEOUT_MS)
  };
}

export function redactSecret(text: string, secret?: string): string {
  let sanitized = text;
  if (secret && secret.length >= 4) {
    sanitized = sanitized.split(secret).join("[REDACTED]");
  }
  sanitized = sanitized.replace(
    /((?:x-api-key|authorization)\s*[:=]\s*(?:bearer\s+)?)([^\s"',;]+)/gi,
    "$1[REDACTED]"
  );
  sanitized = sanitized.replace(/([?&]key=)([^&\s"']+)/gi, "$1[REDACTED]");
  return sanitized;
}

export function parseCliArgs(argv: string[], env: NodeJS.ProcessEnv = process.env): CliOptions {
  let mode: "stdio" | "http" = "stdio";
  let host = env.HOST?.trim() || DEFAULT_HTTP_HOST;
  let port = env.PORT?.trim() ? Number(env.PORT.trim()) : DEFAULT_HTTP_PORT;
  let help = false;
  let version = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--http") {
      mode = "http";
    } else if (arg === "--stdio") {
      mode = "stdio";
    } else if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg === "--version" || arg === "-v") {
      version = true;
    } else if (arg === "--port") {
      const next = argv[++i];
      if (!next) {
        throw new Error("Missing value for --port.");
      }
      port = Number(next);
    } else if (arg?.startsWith("--port=")) {
      port = Number(arg.slice("--port=".length));
    } else if (arg === "--host") {
      const next = argv[++i];
      if (!next) {
        throw new Error("Missing value for --host.");
      }
      host = next.trim();
    } else if (arg?.startsWith("--host=")) {
      host = arg.slice("--host=".length).trim();
    } else {
      throw new Error(`Unknown argument: "${arg}". Use --help for usage.`);
    }
  }

  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Invalid port "${String(port)}". Must be an integer between 0 and 65535.`);
  }

  if (!host) {
    throw new Error("Invalid host: must be a non-empty string.");
  }

  return { mode, host, port, help, version };
}
