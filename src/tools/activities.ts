import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { CWClient } from "../services/cw-client.js";
import { formatResponse } from "../services/response-formatter.js";
import { DEFAULT_PAGE_SIZE } from "../constants.js";

const ListSchema = z.object({
  limit: z.number().int().min(1).max(100).default(DEFAULT_PAGE_SIZE).describe("Max results (1-100)"),
  offset: z.number().int().min(0).default(0).describe("Skip N results for pagination"),
  conditions: z.string().optional().describe('CW filter: name="Follow Up" or status/name="Open"'),
});

const IdSchema = z.object({
  id: z.number().int().describe("ConnectWise activity ID"),
});

const CreateSchema = z.object({
  name: z.string().describe("Activity name/subject"),
  type: z.object({ id: z.number() }).optional().describe("Activity type"),
  status: z.object({ id: z.number() }).optional().describe("Activity status"),
  company: z.object({ id: z.number() }).optional().describe("Associated company"),
  contact: z.object({ id: z.number() }).optional().describe("Associated contact"),
  assignTo: z.object({ id: z.number() }).optional().describe("Member to assign activity to"),
  notes: z.string().optional().describe("Activity notes"),
});

export function registerActivityTools(server: McpServer, client: CWClient): void {
  server.registerTool(
    "cw_list_activities",
    {
      title: "List Activities",
      description: "List sales activities with optional filtering. Supports CW conditions syntax for filtering by name, status, type, etc.",
      inputSchema: ListSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const { limit, offset, conditions } = params;
      const page = Math.floor(offset / limit) + 1;
      const result = await client.get("/sales/activities", { pageSize: limit, page, conditions });
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "name", "type", "status"]) }] };
    },
  );

  server.registerTool(
    "cw_get_activity",
    {
      title: "Get Activity",
      description: "Get a single sales activity by ID with full details.",
      inputSchema: IdSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const result = await client.get(`/sales/activities/${params.id}`);
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );

  server.registerTool(
    "cw_create_activity",
    {
      title: "Create Activity",
      description: "Create a new sales activity. Requires at minimum a name.",
      inputSchema: CreateSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    async (params) => {
      const result = await client.post("/sales/activities", params);
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );
}
