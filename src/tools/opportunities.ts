import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { CWClient } from "../services/cw-client.js";
import { formatResponse } from "../services/response-formatter.js";
import { DEFAULT_PAGE_SIZE } from "../constants.js";

const ListSchema = z.object({
  limit: z.number().int().min(1).max(100).default(DEFAULT_PAGE_SIZE).describe("Max results (1-100)"),
  offset: z.number().int().min(0).default(0).describe("Skip N results for pagination"),
  conditions: z.string().optional().describe('CW filter: status/name="Open" or company/id=7'),
});

const IdSchema = z.object({
  id: z.number().int().describe("ConnectWise opportunity ID"),
});

const CreateSchema = z.object({
  name: z.string().describe("Opportunity name"),
  company: z.object({ id: z.number() }).describe("Associated company"),
  contact: z.object({ id: z.number() }).optional().describe("Primary contact"),
  type: z.object({ id: z.number() }).optional().describe("Opportunity type"),
  status: z.object({ id: z.number() }).optional().describe("Opportunity status/stage"),
  site: z.object({ name: z.string() }).optional().describe("Site name"),
  source: z.string().optional().describe("Lead source"),
  notes: z.string().optional().describe("Opportunity notes"),
  expectedCloseDate: z.string().optional().describe("Expected close date (YYYY-MM-DD)"),
  priority: z.object({ id: z.number() }).optional().describe("Priority level"),
});

const UpdateSchema = z.object({
  id: z.number().int().describe("Opportunity ID to update"),
  operations: z.array(z.object({
    op: z.enum(["replace", "add", "remove"]),
    path: z.string(),
    value: z.unknown().optional(),
  })).describe("JSON Patch operations"),
});

export function registerOpportunityTools(server: McpServer, client: CWClient): void {
  server.registerTool(
    "cw_list_opportunities",
    {
      title: "List Opportunities",
      description: "List sales opportunities with optional filtering. Supports CW conditions syntax for filtering by status, company, etc.",
      inputSchema: ListSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const { limit, offset, conditions } = params;
      const page = Math.floor(offset / limit) + 1;
      const result = await client.get("/sales/opportunities", { pageSize: limit, page, conditions });
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "name", "status", "company"]) }] };
    },
  );

  server.registerTool(
    "cw_get_opportunity",
    {
      title: "Get Opportunity",
      description: "Get a single sales opportunity by ID with full details.",
      inputSchema: IdSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const result = await client.get(`/sales/opportunities/${params.id}`);
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );

  server.registerTool(
    "cw_create_opportunity",
    {
      title: "Create Opportunity",
      description: "Create a new sales opportunity. Requires name and company.",
      inputSchema: CreateSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    async (params) => {
      const result = await client.post("/sales/opportunities", params);
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );

  server.registerTool(
    "cw_update_opportunity",
    {
      title: "Update Opportunity",
      description: "Update an opportunity using JSON Patch operations. Example: [{op: 'replace', path: '/status/id', value: 2}]",
      inputSchema: UpdateSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const result = await client.patch(`/sales/opportunities/${params.id}`, params.operations);
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );
}
