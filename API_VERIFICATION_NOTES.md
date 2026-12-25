# WhiteBridge API Verification Notes

All specifications in this kit were verified directly against the live official documentation at `https://docs.whitebridge.ai/` on 2026-12-25.

## Verified Pages

| Page | URL |
| --- | --- |
| Introduction | `https://docs.whitebridge.ai/` |
| Authentication | `https://docs.whitebridge.ai/authentication.html` |
| Errors | `https://docs.whitebridge.ai/errors.html` |
| Rate Limits | `https://docs.whitebridge.ai/rate-limits.html` |
| Search Candidates | `https://docs.whitebridge.ai/search-candidates.html` |
| Create Lookup | `https://docs.whitebridge.ai/create-lookup.html` |
| Get Lookup | `https://docs.whitebridge.ai/get-lookup.html` |
| Get Lookup Datasources | `https://docs.whitebridge.ai/get-lookup-datasources.html` |
| Download PDF | `https://docs.whitebridge.ai/download-pdf.html` |
| Get History | `https://docs.whitebridge.ai/get-history.html` |
| Get Current User | `https://docs.whitebridge.ai/get-user.html` |
| Support | `https://docs.whitebridge.ai/support.html` |

## Verified Base URL & Endpoints

- **Base URL:** `https://api.whitebridge.ai/` (HTTPS only, JSON)
- **Authentication:** `X-API-Key: YOUR_API_KEY` header (recommended) or `?key=YOUR_API_KEY` query parameter (discouraged by docs due to access-log exposure). API keys are provisioned at `https://search.whitebridge.ai/integrations`.
- **Support Email:** `support@whitebridge.ai`

| Method | Path | MCP Tool Name | Rate Limit |
| --- | --- | --- | --- |
| `GET` | `/users/me` | `get_current_user` | 100 req/hr |
| `GET` | `/search` | `search_candidates` | 50 req/hr |
| `POST` | `/lookups` | `create_lookup` | 20 req/hr |
| `GET` | `/lookups/{lookupId}` | `get_lookup` | 100 req/hr |
| `GET` | `/lookups/{lookupId}/datasources` | `get_lookup_datasources` | 100 req/hr |
| `GET` | `/lookups/{lookupId}/pdf` | `download_lookup_pdf` | 100 req/hr |
| `GET` | `/history` | `get_lookup_history` | 100 req/hr |

## Documented Ambiguities & Discrepancies

The following gaps or inconsistencies exist in the published documentation and are handled explicitly in this kit:

1. **Error payload shape mismatch (`errors.html`)**
   - General error example uses `{"success": false, "error": "Error message"}`.
   - Rate-limit (429) example uses `{"success": false, "message": "Rate limit exceeded."}`.
   - **Handling:** The MCP client extracts `error`, then `message`, then raw text fallback. OpenAPI models both optional fields on `ErrorResponse`.

2. **HTTP status code `403` and `204` (`errors.html`)**
   - The error table lists `200`, `204`, `400`, `401`, `404`, `429`, `500` — `403 Forbidden` is omitted.
   - **Handling:** The MCP client handles `403` cleanly as a non-retryable permission/auth error alongside `401`. `204` returns `null` without attempting JSON parsing.

3. **Rate-limit headers undocumented (`rate-limits.html`)**
   - No `Retry-After` or `X-RateLimit-*` response headers are documented.
   - **Handling:** The client surfaces `Retry-After` if present at runtime, otherwise advises retrying in the next hourly window with exponential backoff.

4. **Upstream Bearer auth not documented (`authentication.html`)**
   - WhiteBridge API documents `X-API-Key` header and `?key=` query param only. `Authorization: Bearer` is NOT documented upstream.
   - **Handling:** Upstream calls always use `X-API-Key` (never query params). In Streamable HTTP MCP server mode, inbound `X-API-Key` or `Authorization: Bearer <key>` headers are accepted from MCP clients (for platforms that prefer Bearer headers) and forwarded upstream strictly as `X-API-Key`.

5. **Lookup `status` and `stage` enums undocumented (`get-lookup.html`)**
   - Docs type `status` and `stage` as `string` without enumerating valid values (the example shows `"status": "success"` and omits `stage`).
   - **Handling:** Typed as open `string` (not restricted enum) in TypeScript, Zod, and OpenAPI.

6. **`education[]` field name discrepancy (`get-lookup.html`)**
   - The schema table specifies `imageUrl` (optional) on `School`.
   - The example JSON response uses `logoUrl` instead of `imageUrl`.
   - **Handling:** OpenAPI and TypeScript allow both optional `imageUrl` and `logoUrl` on `School`.

7. **Example response drift (`get-lookup.html`)**
   - The example omits `stage`, `trial`, `preview`, and `candidate`, while including `data.slug` (not listed in the `LookupData` table).
   - `LookupData` image fields in the example use protocol-relative URLs (e.g. `//images.ctfassets.net/...`).
   - **Handling:** Optional fields are marked optional, `slug` is documented as an optional string, and additional properties are tolerated.

8. **Date formats (`get-lookup.html`, `get-history.html`, `get-lookup-datasources.html`, `get-user.html`)**
   - `get-lookup.html` labels timestamp fields as `Date` in tables; examples mix ISO 8601 timestamps (`2024-05-10T13:50:21.293Z`) and calendar dates (`2015-10-09`).
   - **Handling:** Modeled as `string` (not strict `date-time` validation) in TypeScript and Zod so both formats parse cleanly.

9. **`create_lookup` defaults & webhook schema (`create-lookup.html`)**
   - Default value of `preview` when omitted is not stated (always pass `preview` explicitly when calling from agents; `false` deducts a credit).
   - Webhook POST payload schema, signature header, and retry policy for `webhookUrl` are not documented.
   - `metadata` is described as `object` (key-value pairs) on `POST /lookups` and `Record<string, string>` on `GET /lookups/{lookupId}`.

10. **`search_candidates` pagination & nullable fields (`search-candidates.html`, `create-lookup.html`)**
    - `create-lookup.html` notes `avatarUrl` should be omitted if `null` when building a `candidate` object, implying search results can return `avatarUrl: null` even though the search example shows a string URL.
    - Behavior of `next` on the final page (omitted vs `null` vs empty string) is not explicitly specified.

11. **`download_lookup_pdf` returns JSON URL, not PDF bytes (`download-pdf.html`)**
    - `GET /lookups/{lookupId}/pdf` returns `{"url": "https://www.googleapis.com/download/storage/..."}`.
    - URL expiration duration is undocumented.

12. **`get_lookup_history` pagination & `avatarUrl` nullability (`get-history.html`)**
    - No query parameters (`limit`, `offset`, `next`) are documented.
    - `avatarUrl` is documented as `string` (non-nullable), unlike `get-user.html` where `photoURL` is `string | null`.
    - `location` and `candidateId` are explicitly documented as `string | null`.

13. **`SocialMedia.recentPosts` / `topPost` duplicated count fields (`get-lookup.html`)**
    - The `Post` table lists both `comments`/`likes`/`shares` and `commentCount`/`likeCount`/`shareCount`. Preserved as-is in OpenAPI and TypeScript types.

14. **`POST /lookups` response status (`create-lookup.html`)**
    - Docs do not distinguish between `200 OK` and `201 Created`. Both 2xx responses are handled cleanly.
