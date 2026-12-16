import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { CWClient } from "../services/cw-client.js";
import { formatResponse } from "../services/response-formatter.js";
import { DEFAULT_PAGE_SIZE } from "../constants.js";

const ListSchema = z.object({
  limit: z.number().int().min(1).max(100).default(DEFAULT_PAGE_SIZE).describe("Max results (1-100)"),
  offset: z.number().int().min(0).default(0).describe("Skip N results for pagination"),
  conditions: z.string().optional().describe('CW filter: status/name="Active"'),
});

const IdSchema = z.object({
  id: z.number().int().describe("ConnectWise company ID"),
});

const CreateSchema = z.object({
  name: z.string().describe("Company name"),
  identifier: z.string().optional().describe("Short identifier"),
  type: z.object({ id: z.number() }).optional().describe("Company type"),
  status: z.object({ id: z.number() }).optional().describe("Company status"),
  site: z.object({ name: z.string() }).optional().describe("Default site"),
});

const UpdateSchema = z.object({
  id: z.number().int().describe("Company ID to update"),
  operations: z.array(z.object({
    op: z.enum(["replace", "add", "remove"]),
    path: z.string(),
    value: z.unknown().optional(),
  })).describe("JSON Patch operations"),
});

const NotesSchema = z.object({
  id: z.number().int().describe("Company ID"),
  limit: z.number().int().min(1).max(100).default(DEFAULT_PAGE_SIZE).optional(),
  offset: z.number().int().min(0).default(0).optional(),
});

export function registerCompanyTools(server: McpServer, client: CWClient): void {
  server.registerTool(
    "cw_list_companies",
    {
      title: "List Companies",
      description: "List companies with optional filtering. Supports CW conditions syntax for filtering by status, type, etc.",
      inputSchema: ListSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const { limit, offset, conditions } = params;
      const page = Math.floor(offset / limit) + 1;
      const result = await client.get("/company/companies", { pageSize: limit, page, conditions });
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "identifier", "name", "status"]) }] };
    },
  );

  server.registerTool(
    "cw_get_company",
    {
      title: "Get Company",
      description: "Get a single company by ID with full details.",
      inputSchema: IdSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const result = await client.get(`/company/companies/${params.id}`);
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );

  server.registerTool(
    "cw_create_company",
    {
      title: "Create Company",
      description: "Create a new company. Requires at minimum a name.",
      inputSchema: CreateSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    async (params) => {
      const result = await client.post("/company/companies", params);
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );

  server.registerTool(
    "cw_update_company",
    {
      title: "Update Company",
      description: "Update a company using JSON Patch operations. Example: [{op: 'replace', path: '/name', value: 'New Name'}]",
      inputSchema: UpdateSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const result = await client.patch(`/company/companies/${params.id}`, params.operations);
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );

  server.registerTool(
    "cw_list_company_notes",
    {
      title: "List Company Notes",
      description: "List notes for a specific company.",
      inputSchema: NotesSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const { id, limit = DEFAULT_PAGE_SIZE, offset = 0 } = params;
      const page = Math.floor(offset / limit) + 1;
      const result = await client.get(`/company/companies/${id}/notes`, { pageSize: limit, page });
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "text", "flaggedBy"]) }] };
    },
  );
}
