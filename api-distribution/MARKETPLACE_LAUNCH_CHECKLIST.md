# Marketplace & Directory Launch Checklist

This kit is built and locally verified. Zero external pushes, publishes, or submissions have been performed. Follow these steps in order when ready to launch.

## 0. Pre-Launch Edits (Once Public Repo & Org Names Are Final)

- [x] Create public GitHub repository (`https://github.com/skrmahas/whitebridge-mcp`) with MCP server files at the repository root.
- [x] Update `glama.json` `maintainers` array (`["skrmahas"]`) with the GitHub username who will claim the listing on Glama.
- [ ] Confirm `package.json` `name` (`@whitebridge-ai/mcp-server`, planned npm package once the `@whitebridge-ai` scope is registered), `repository.url` (`git+https://github.com/skrmahas/whitebridge-mcp.git`), and `mcpName` (`ai.whitebridge/mcp-server`) match the final npm scope and domain namespace.
- [ ] Confirm `server.json` `repository.url` (`https://github.com/skrmahas/whitebridge-mcp`) and `packages[0].identifier` match; optionally add `remotes[]` (`streamable-http`) once a public HTTPS endpoint (e.g. `https://mcp.whitebridge.ai/mcp`) is deployed.
- [x] Commit `package-lock.json` so `Dockerfile`'s `npm ci --ignore-scripts` uses pinned lockfile versions.
- [ ] Confirm `API_VERIFICATION_NOTES.md` discrepancies with WhiteBridge engineering if you want to tighten `school.logoUrl`, `status`/`stage` enums, or `create_lookup` `preview` default.

## 1. Publish to npm

- [ ] Verify npm org scope `@whitebridge-ai` access (`npm whoami`).
- [ ] Run clean check locally:
  ```bash
  npm ci
  npm run typecheck
  npm run build
  npm test
  npm pack --dry-run
  ```
- [ ] Verify `package.json` contains `"mcpName": "ai.whitebridge/mcp-server"` (required for Official MCP Registry npm ownership check).
- [ ] Publish:
  ```bash
  npm publish --access public
  ```
- [ ] Smoke-test with `npx -y @whitebridge-ai/mcp-server --help` and `--version`.

## 2. Official MCP Registry (`registry.modelcontextprotocol.io`)

- [ ] Install `mcp-publisher` CLI (see `https://github.com/modelcontextprotocol/registry/blob/main/docs/modelcontextprotocol-io/quickstart.mdx`).
- [ ] Prove namespace ownership for `ai.whitebridge` (DNS TXT record or GitHub namespace if switching to `io.github.<org>/whitebridge-mcp`).
- [ ] Authenticate:
  ```bash
  mcp-publisher login dns --domain whitebridge.ai   # or: login github
  ```
- [ ] Validate & publish `server.json`:
  ```bash
  mcp-publisher validate server.json
  mcp-publisher publish server.json
  ```
- [ ] Confirm listing appears via Registry API (`GET https://registry.modelcontextprotocol.io/v0/servers?search=whitebridge`).

## 3. Deploy Hosted Streamable HTTP Container (Unlocks Remote Marketplaces)

- [ ] Build & push Docker image:
  ```bash
  docker build -t ghcr.io/skrmahas/whitebridge-mcp:1.0.0 .
  docker push ghcr.io/skrmahas/whitebridge-mcp:1.0.0
  ```
- [ ] Deploy behind HTTPS (Cloud Run, Fly.io, Render, ECS, etc.) with port `3100` and health check `/health`.
- [ ] Do NOT bake a production `WHITEBRIDGE_API_KEY` into the hosted image; callers pass their own key via `X-API-Key` or `Authorization: Bearer <key>`.
- [ ] Smoke-test `GET https://<host>/health` returns `200 {"status":"ok",...}` and `POST https://<host>/mcp` responds to `initialize` + `tools/list`.

## 4. Glama (`glama.ai/mcp/servers`)

- [ ] Ensure `Dockerfile` and `glama.json` (with real maintainer GitHub usernames) are on the default branch of the public GitHub repo.
- [ ] Submit the GitHub repo URL at `https://glama.ai/mcp/servers`.
- [ ] Confirm Glama's automated Docker build succeeds and introspects all 7 tools (works without `WHITEBRIDGE_API_KEY` because startup is introspection-safe).
- [ ] Complete **Claim Ownership** flow using GitHub auth matching `glama.json`.

## 5. Smithery (`smithery.ai`)

- [ ] Ensure `Dockerfile` and `smithery.yaml` are on the default branch of the public GitHub repo.
- [ ] Connect the repository in Smithery (`https://smithery.ai/new`) and choose Container / Custom Deploy.
- [ ] Verify Smithery renders the `configSchema` form (`WHITEBRIDGE_API_KEY`, optional `WHITEBRIDGE_API_BASE_URL`, `WHITEBRIDGE_TIMEOUT_MS`).
- [ ] Run a test session in the Smithery Playground using a sandbox/test key (check `get_current_user` and `search_candidates`).

## 6. Meta Muse Connector Platform & ChatGPT Plugin Directory / Actions

- **MCP Connector path (Streamable HTTP):**
  - [ ] Register hosted HTTPS endpoint `https://<host>/mcp` with auth header `X-API-Key` (or `Authorization: Bearer`).
  - [ ] Confirm tool annotations (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`) appear accurately — especially `create_lookup` (`readOnlyHint: false`, credit cost noted in description).
  - [ ] Provide privacy policy URL, support email (`support@whitebridge.ai`), and test credentials if required by review.
- **ChatGPT Actions (OpenAPI) path:**
  - [ ] Import `api-distribution/whitebridge-openapi.yaml` directly into GPT Action schema editor.
  - [ ] Configure Authentication → API Key → Auth Type: Custom → Header Name: `X-API-Key`.
  - [ ] Note `https://docs.whitebridge.ai/privacy` (add live Privacy Policy URL before publishing publicly).

## 7. RapidAPI Studio (`rapidapi.com`)

- [ ] Create a new API project in RapidAPI Studio.
- [ ] Import `api-distribution/whitebridge-openapi.yaml` (OpenAPI 3.1.0).
- [ ] Confirm base URL `https://api.whitebridge.ai` and verify upstream header injection (`X-API-Key`).
- [ ] Configure monetization tiers aligned with WhiteBridge credit costs and documented rate limits (`POST /lookups` 20/hr, `GET /search` 50/hr, other 100/hr).
- [ ] Hide or mark deprecated `candidateId` examples in RapidAPI tutorials in favor of `candidate`.
- [ ] Test every endpoint in RapidAPI Studio console with a dedicated test key, then publish.

## 8. Postman Public API Network (`postman.com`)

- [ ] Create or verify the public WhiteBridge team workspace on Postman.
- [ ] Import `api-distribution/whitebridge-postman-collection.json` (Collection v2.1) and optionally `whitebridge-openapi.yaml` as the API definition.
- [ ] Verify NO real API key is stored in initial/current values (keep `YOUR_WHITEBRIDGE_API_KEY` placeholder).
- [ ] Run collection smoke tests locally with a private environment variable (`apiKey`).
- [ ] Add workspace overview docs, auth instructions (`https://search.whitebridge.ai/integrations`), and link to `https://docs.whitebridge.ai/`.
- [ ] Make workspace public and submit for Public API Network indexing.

## 9. Unblock GitHub Awesome Lists

- **`soxoj/awesome-osint-mcp-servers`:**
  - [ ] Only open PR AFTER the public GitHub repo + npm package are live (and preferably Glama/Smithery build badge passing).
  - [ ] Match the repository's exact entry format and category; include one-line description, link to repo, and MCP transport support (`stdio` & `streamable-http`).
- **`public-apis/public-apis`:**
  - [ ] Check current PR guidelines (requires HTTPS, documented auth type `apiKey`, CORS/free tier status accuracy — do NOT claim free tier unless a public trial/free quota exists!).
  - [ ] Link directly to `https://docs.whitebridge.ai/`.
