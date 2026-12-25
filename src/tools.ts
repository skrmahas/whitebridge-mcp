import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { WhiteBridgeApiError, type WhiteBridgeClient } from "./client.js";
import { redactSecret } from "./config.js";
import {
  createLookupInputShape,
  createLookupSchema,
  downloadLookupPdfInputShape,
  getLookupDatasourcesInputShape,
  getLookupInputShape,
  searchCandidatesInputShape
} from "./schemas.js";

function formatJsonResult(data: unknown): CallToolResult {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(data, null, 2)
      }
    ]
  };
}

function formatErrorResult(error: unknown, apiKey?: string): CallToolResult {
  if (error instanceof WhiteBridgeApiError) {
    return {
      isError: true,
      content: [
        {
          type: "text",
          text: JSON.stringify({ error: error.toJSON() }, null, 2)
        }
      ]
    };
  }

  const rawMessage = error instanceof Error ? error.message : String(error);
  return {
    isError: true,
    content: [
      {
        type: "text",
        text: JSON.stringify(
          {
            error: {
              code: "NETWORK_ERROR",
              message: redactSecret(rawMessage, apiKey),
              retryable: false
            }
          },
          null,
          2
        )
      }
    ]
  };
}

export function registerWhiteBridgeTools(
  server: McpServer,
  client: WhiteBridgeClient,
  apiKeyForRedaction?: string
): void {
  server.registerTool(
    "get_current_user",
    {
      title: "Get Current User",
      description:
        "Retrieve the authenticated WhiteBridge user profile, remaining credit balance, customFields, and active subscription plans (GET /users/me).",
      inputSchema: {},
      annotations: {
        title: "Get Current User",
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true
      }
    },
    async () => {
      try {
        const user = await client.getCurrentUser();
        return formatJsonResult(user);
      } catch (error) {
        return formatErrorResult(error, apiKeyForRedaction);
      }
    }
  );

  server.registerTool(
    "search_candidates",
    {
      title: "Search Candidates",
      description:
        "Search the WhiteBridge global database for candidate profiles before creating a detailed lookup report (GET /search). Supports linkedin, facebook, instagram, x, and tiktok with cursor pagination via 'next'. Rate limit: 50 requests/hour.",
      inputSchema: searchCandidatesInputShape,
      annotations: {
        title: "Search Candidates",
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true
      }
    },
    async ({ query, type, next }) => {
      try {
        const result = await client.searchCandidates({ query, type, next });
        return formatJsonResult(result);
      } catch (error) {
        return formatErrorResult(error, apiKeyForRedaction);
      }
    }
  );

  server.registerTool(
    "create_lookup",
    {
      title: "Create Lookup",
      description:
        "Start a comprehensive people-intelligence lookup report (POST /lookups). Reports typically complete in 3-5 minutes and can be retrieved with get_lookup, get_lookup_datasources, or download_lookup_pdf. Provide either 'candidate' (preferred) or deprecated 'candidateId', not both. Setting preview=false deducts credit. Rate limit: 20 requests/hour.",
      inputSchema: createLookupInputShape,
      annotations: {
        title: "Create Lookup",
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true
      }
    },
    async (args) => {
      const parsed = createLookupSchema.safeParse(args);
      if (!parsed.success) {
        const message = parsed.error.issues.map((issue) => issue.message).join("; ");
        return formatErrorResult(
          new WhiteBridgeApiError({
            code: "BAD_REQUEST",
            message,
            retryable: false,
            suggestion:
              "Provide either 'candidate' ({ fullName, sources: [url], ... }) or deprecated 'candidateId', not both."
          }),
          apiKeyForRedaction
        );
      }

      try {
        const result = await client.createLookup(parsed.data);
        return formatJsonResult(result);
      } catch (error) {
        return formatErrorResult(error, apiKeyForRedaction);
      }
    }
  );

  server.registerTool(
    "get_lookup",
    {
      title: "Get Lookup",
      description:
        "Retrieve status, metadata, and generated report data for a specific lookup by lookupId (GET /lookups/{lookupId}). Includes personal details, career history, education, brand preferences, hobbies, adverse media, data breaches, online presence, and social media analytics when completed.",
      inputSchema: getLookupInputShape,
      annotations: {
        title: "Get Lookup",
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true
      }
    },
    async ({ lookupId }) => {
      try {
        const result = await client.getLookup(lookupId);
        return formatJsonResult(result);
      } catch (error) {
        return formatErrorResult(error, apiKeyForRedaction);
      }
    }
  );

  server.registerTool(
    "get_lookup_datasources",
    {
      title: "Get Lookup Datasources",
      description:
        "Retrieve the raw collected data sources used to generate a lookup report (GET /lookups/{lookupId}/datasources). Each item includes date, lookupId, source URL, and raw JSON-encoded or plain text data.",
      inputSchema: getLookupDatasourcesInputShape,
      annotations: {
        title: "Get Lookup Datasources",
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true
      }
    },
    async ({ lookupId }) => {
      try {
        const result = await client.getLookupDatasources(lookupId);
        return formatJsonResult(result);
      } catch (error) {
        return formatErrorResult(error, apiKeyForRedaction);
      }
    }
  );

  server.registerTool(
    "download_lookup_pdf",
    {
      title: "Download Lookup PDF",
      description:
        "Generate a PDF version of a lookup report and return its download URL (GET /lookups/{lookupId}/pdf). Returns JSON containing the 'url' field rather than raw PDF bytes.",
      inputSchema: downloadLookupPdfInputShape,
      annotations: {
        title: "Download Lookup PDF",
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true
      }
    },
    async ({ lookupId }) => {
      try {
        const result = await client.downloadLookupPdf(lookupId);
        return formatJsonResult(result);
      } catch (error) {
        return formatErrorResult(error, apiKeyForRedaction);
      }
    }
  );

  server.registerTool(
    "get_lookup_history",
    {
      title: "Get Lookup History",
      description:
        "Retrieve the authenticated user's past lookup history sorted by most recent first (GET /history).",
      inputSchema: {},
      annotations: {
        title: "Get Lookup History",
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true
      }
    },
    async () => {
      try {
        const result = await client.getLookupHistory();
        return formatJsonResult(result);
      } catch (error) {
        return formatErrorResult(error, apiKeyForRedaction);
      }
    }
  );
}
