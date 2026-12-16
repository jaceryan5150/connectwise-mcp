import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { CWClient } from "../services/cw-client.js";
import { formatResponse } from "../services/response-formatter.js";
import { DEFAULT_PAGE_SIZE } from "../constants.js";

const ListSchema = z.object({
  limit: z.number().int().min(1).max(100).default(DEFAULT_PAGE_SIZE).describe("Max results (1-100)"),
  offset: z.number().int().min(0).default(0).describe("Skip N results for pagination"),
  conditions: z.string().optional().describe('CW filter: company/id=7 or type/name="Server"'),
});

const IdSchema = z.object({
  id: z.number().int().describe("ConnectWise configuration ID"),
});

const CreateSchema = z.object({
  name: z.string().describe("Configuration name"),
  company: z.object({ id: z.number() }).describe("Company to associate configuration with"),
  type: z.object({ id: z.number() }).optional().describe("Configuration type"),
  status: z.object({ id: z.number() }).optional().describe("Configuration status"),
  serialNumber: z.string().optional().describe("Serial number"),
  modelNumber: z.string().optional().describe("Model number"),
  tagNumber: z.string().optional().describe("Tag number"),
  vendorNotes: z.string().optional().describe("Vendor notes"),
  notes: z.string().optional().describe("Internal notes"),
});

const UpdateSchema = z.object({
  id: z.number().int().describe("Configuration ID to update"),
  operations: z.array(z.object({
    op: z.enum(["replace", "add", "remove"]),
    path: z.string(),
    value: z.unknown().optional(),
  })).describe("JSON Patch operations"),
});

export function registerConfigurationTools(server: McpServer, client: CWClient): void {
  server.registerTool(
    "cw_list_configurations",
    {
      title: "List Configurations",
      description: "List configurations (managed assets/devices) with optional filtering. Supports CW conditions syntax.",
      inputSchema: ListSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const { limit, offset, conditions } = params;
      const page = Math.floor(offset / limit) + 1;
      const result = await client.get("/company/configurations", { pageSize: limit, page, conditions });
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "name", "type", "status", "company"]) }] };
    },
  );

  server.registerTool(
    "cw_get_configuration",
    {
      title: "Get Configuration",
      description: "Get a single configuration by ID with full details.",
      inputSchema: IdSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const result = await client.get(`/company/configurations/${params.id}`);
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );

  server.registerTool(
    "cw_create_configuration",
    {
      title: "Create Configuration",
      description: "Create a new configuration (managed asset/device). Requires name and company.",
      inputSchema: CreateSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    async (params) => {
      const result = await client.post("/company/configurations", params);
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );

  server.registerTool(
    "cw_update_configuration",
    {
      title: "Update Configuration",
      description: "Update a configuration using JSON Patch operations. Example: [{op: 'replace', path: '/name', value: 'New Server'}]",
      inputSchema: UpdateSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const result = await client.patch(`/company/configurations/${params.id}`, params.operations);
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );
}
