# @whitebridge-ai/mcp-server

Official-spec Model Context Protocol (MCP) server for the [WhiteBridge People Intelligence API](https://docs.whitebridge.ai/).

Supports both **stdio** (local desktop/CLI agents) and **Streamable HTTP** (hosted multi-tenant/container deployments) with strict Zod validation, structured error handling, API key redaction, and zero live dependencies beyond `@modelcontextprotocol/sdk` and `zod`.

## Features

- **7 tools** mapped 1-to-1 to the published WhiteBridge REST API endpoints:
  - `get_current_user` (`GET /users/me`)
  - `search_candidates` (`GET /search`)
  - `create_lookup` (`POST /lookups`)
  - `get_lookup` (`GET /lookups/{lookupId}`)
  - `get_lookup_datasources` (`GET /lookups/{lookupId}/datasources`)
  - `download_lookup_pdf` (`GET /lookups/{lookupId}/pdf`)
  - `get_lookup_history` (`GET /history`)
- **Dual transport:**
  - `stdio` (default) for Claude Desktop, Claude Code, Cursor, omp, Codex
  - `streamable-http` (`--http --port 3100`, serving `/mcp` and `/health`) for Glama, Smithery, Grok Bot, Meta Muse Connector Platform, and ChatGPT MCP connectors
- **Secure auth handling:**
  - Always sends upstream authentication as `X-API-Key` header (never `?key=` query params).
  - HTTP mode accepts per-request `X-API-Key` or `Authorization: Bearer <key>` headers (falling back to `WHITEBRIDGE_API_KEY`).
  - Scrubs API keys from all error responses and logs.
- **Introspection-safe startup:** Starts and responds to `initialize` and `tools/list` even if `WHITEBRIDGE_API_KEY` is unset (tool invocations return `MISSING_API_KEY`).

## Prerequisites

- Node.js `>= 20.0.0`
- A WhiteBridge API key from [https://search.whitebridge.ai/integrations](https://search.whitebridge.ai/integrations)

## Environment Variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `WHITEBRIDGE_API_KEY` | Yes (for tool calls) | — | WhiteBridge API key. In `--http` mode, per-request headers override this value. |
| `WHITEBRIDGE_API_BASE_URL` | No | `https://api.whitebridge.ai` | Override upstream API base URL. |
| `WHITEBRIDGE_TIMEOUT_MS` | No | `30000` | Upstream HTTP timeout in milliseconds. |
| `HOST` | No | `127.0.0.1` | Default HTTP bind host in `--http` mode (`0.0.0.0` in Docker). |
| `PORT` | No | `3100` | Default HTTP listen port in `--http` mode. |

## Usage

### Run locally (stdio)

From source (recommended until the `@whitebridge-ai/mcp-server` npm scope is published):

```bash
git clone https://github.com/skrmahas/whitebridge-mcp.git
cd whitebridge-mcp
npm install
npm run build
WHITEBRIDGE_API_KEY=your_api_key npm start
```

Or via npm once `@whitebridge-ai/mcp-server` is published:

```bash
WHITEBRIDGE_API_KEY=your_api_key npx -y @whitebridge-ai/mcp-server
```

### Run locally (Streamable HTTP)

```bash
npx -y @whitebridge-ai/mcp-server --http --port 3100
```

Endpoints:
- `POST /mcp` — Stateless Streamable HTTP MCP endpoint
- `GET /health` — Health check returning JSON status

Send your key per request via either:
- `X-API-Key: your_api_key`
- `Authorization: Bearer your_api_key`

### Docker

```bash
docker build -t whitebridge-mcp .
docker run -p 3100:3100 -e WHITEBRIDGE_API_KEY=your_api_key whitebridge-mcp
```

## Client Configuration Snippets

### Claude Code

```bash
claude mcp add whitebridge \
  -e WHITEBRIDGE_API_KEY=your_api_key \
  -- npx -y @whitebridge-ai/mcp-server
```

### Claude Desktop (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "whitebridge": {
      "command": "npx",
      "args": ["-y", "@whitebridge-ai/mcp-server"],
      "env": {
        "WHITEBRIDGE_API_KEY": "your_api_key"
      }
    }
  }
}
```

### Cursor (`.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "whitebridge": {
      "command": "npx",
      "args": ["-y", "@whitebridge-ai/mcp-server"],
      "env": {
        "WHITEBRIDGE_API_KEY": "your_api_key"
      }
    }
  }
}
```

### ChatGPT / Remote Connectors (Streamable HTTP)

Deploy the container behind HTTPS (e.g. `https://mcp.whitebridge.ai/mcp`) and configure:
- **MCP Server URL:** `https://mcp.whitebridge.ai/mcp`
- **Authentication:** Header `X-API-Key` or Bearer token (`Authorization: Bearer <WHITEBRIDGE_API_KEY>`)

### Grok Bot / Meta Muse Connector Platform

Use your hosted Streamable HTTP endpoint:
- **Transport:** `streamable-http`
- **Endpoint:** `https://<your-hosted-domain>/mcp`
- **Health Check:** `https://<your-hosted-domain>/health`
- **Auth Header:** `X-API-Key: <WHITEBRIDGE_API_KEY>` (or `Authorization: Bearer <WHITEBRIDGE_API_KEY>`)

## Tools Reference

| Tool | Endpoint | Read-Only | Rate Limit | Description |
| --- | --- | --- | --- | --- |
| `get_current_user` | `GET /users/me` | Yes | 100/hr | Profile, credits, custom fields, and active plans. |
| `search_candidates` | `GET /search` | Yes | 50/hr | Search `linkedin`, `facebook`, `instagram`, `x`, or `tiktok` with cursor pagination. |
| `create_lookup` | `POST /lookups` | No | 20/hr | Start a lookup report (`preview: false` deducts credit). Prefer `candidate` over deprecated `candidateId`. |
| `get_lookup` | `GET /lookups/{lookupId}` | Yes | 100/hr | Retrieve lookup status and full report data. |
| `get_lookup_datasources` | `GET /lookups/{lookupId}/datasources` | Yes | 100/hr | Raw collected data sources for a lookup. |
| `download_lookup_pdf` | `GET /lookups/{lookupId}/pdf` | Yes | 100/hr | Returns JSON `{ url }` pointing to the generated PDF. |
| `get_lookup_history` | `GET /history` | Yes | 100/hr | Past lookup history sorted most recent first. |

### Available Lookup Sections

`overview`, `selling`, `career`, `leisure`, `events`, `adverseMedia`, `gallery`, `socialMedia`, `onlinePresence`, `dataBreaches`.

## API Distribution Kit

This repository also includes machine-readable API specs at:

- `api-distribution/whitebridge-openapi.yaml` — OpenAPI 3.1.0 specification (for RapidAPI, ChatGPT Actions, Postman, and SDK generators)
- `api-distribution/whitebridge-postman-collection.json` — Postman Collection v2.1
- `api-distribution/MARKETPLACE_LAUNCH_CHECKLIST.md` — Publishing checklist for npm, MCP Registry, Glama, Smithery, RapidAPI, and Postman
- `API_VERIFICATION_NOTES.md` — Notes comparing the specs against WhiteBridge API documentation

## Development

```bash
npm install
npm run typecheck
npm run build
npm test
```

## License

MIT
