import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { CWClient } from "../services/cw-client.js";
import { formatResponse } from "../services/response-formatter.js";
import { DEFAULT_PAGE_SIZE } from "../constants.js";

const ListSchema = z.object({
  limit: z.number().int().min(1).max(100).default(DEFAULT_PAGE_SIZE).describe("Max results (1-100)"),
  offset: z.number().int().min(0).default(0).describe("Skip N results for pagination"),
  conditions: z.string().optional().describe("CW filter conditions"),
});

const IdSchema = z.object({
  id: z.number().int().describe("ConnectWise callback ID"),
});

const CreateSchema = z.object({
  url: z.string().url().describe("Callback URL to receive notifications"),
  objectId: z.number().int().describe("Object ID to watch for changes"),
  type: z.string().describe("Callback type (e.g. ticket, company, contact)"),
  level: z.string().describe("Callback level (e.g. owner, member)"),
  description: z.string().optional().describe("Description of the callback"),
});

export function registerCallbackTools(server: McpServer, client: CWClient): void {
  server.registerTool(
    "cw_list_callbacks",
    {
      title: "List Callbacks",
      description: "List registered callback entries with optional filtering.",
      inputSchema: ListSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const { limit, offset, conditions } = params;
      const page = Math.floor(offset / limit) + 1;
      const result = await client.get("/system/callbacks", { pageSize: limit, page, conditions });
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "url", "type", "level", "objectId"]) }] };
    },
  );

  server.registerTool(
    "cw_get_callback",
    {
      title: "Get Callback",
      description: "Get a single callback entry by ID.",
      inputSchema: IdSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const result = await client.get(`/system/callbacks/${params.id}`);
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );

  server.registerTool(
    "cw_create_callback",
    {
      title: "Create Callback",
      description: "Register a new callback URL to receive notifications for changes to a specific object type.",
      inputSchema: CreateSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    async (params) => {
      const result = await client.post("/system/callbacks", params);
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );

  server.registerTool(
    "cw_delete_callback",
    {
      title: "Delete Callback",
      description: "Remove a registered callback by ID. This stops notifications to the callback URL.",
      inputSchema: IdSchema,
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const result = await client.delete(`/system/callbacks/${params.id}`);
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: "Callback deleted successfully." }] };
    },
  );
}
