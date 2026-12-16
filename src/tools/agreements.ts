import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { CWClient } from "../services/cw-client.js";
import { formatResponse } from "../services/response-formatter.js";
import { DEFAULT_PAGE_SIZE } from "../constants.js";

const ListSchema = z.object({
  limit: z.number().int().min(1).max(100).default(DEFAULT_PAGE_SIZE).describe("Max results (1-100)"),
  offset: z.number().int().min(0).default(0).describe("Skip N results for pagination"),
  conditions: z.string().optional().describe('CW filter: company/id=7 or type/name="Managed Services"'),
});

const IdSchema = z.object({
  id: z.number().int().describe("ConnectWise agreement ID"),
});

const SubResourceSchema = z.object({
  id: z.number().int().describe("Agreement ID"),
  limit: z.number().int().min(1).max(100).default(DEFAULT_PAGE_SIZE).optional(),
  offset: z.number().int().min(0).default(0).optional(),
});

export function registerAgreementTools(server: McpServer, client: CWClient): void {
  server.registerTool(
    "cw_list_agreements",
    {
      title: "List Agreements",
      description: "List agreements with optional filtering. Supports CW conditions syntax for filtering by company, type, etc.",
      inputSchema: ListSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const { limit, offset, conditions } = params;
      const page = Math.floor(offset / limit) + 1;
      const result = await client.get("/finance/agreements", { pageSize: limit, page, conditions });
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "name", "type", "company"]) }] };
    },
  );

  server.registerTool(
    "cw_get_agreement",
    {
      title: "Get Agreement",
      description: "Get a single agreement by ID with full details.",
      inputSchema: IdSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const result = await client.get(`/finance/agreements/${params.id}`);
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );

  server.registerTool(
    "cw_list_agreement_additions",
    {
      title: "List Agreement Additions",
      description: "List additions for a specific agreement.",
      inputSchema: SubResourceSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const { id, limit = DEFAULT_PAGE_SIZE, offset = 0 } = params;
      const page = Math.floor(offset / limit) + 1;
      const result = await client.get(`/finance/agreements/${id}/additions`, { pageSize: limit, page });
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "product", "quantity", "billCustomer"]) }] };
    },
  );

  server.registerTool(
    "cw_list_agreement_adjustments",
    {
      title: "List Agreement Adjustments",
      description: "List adjustments for a specific agreement.",
      inputSchema: SubResourceSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const { id, limit = DEFAULT_PAGE_SIZE, offset = 0 } = params;
      const page = Math.floor(offset / limit) + 1;
      const result = await client.get(`/finance/agreements/${id}/adjustments`, { pageSize: limit, page });
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "description", "amount", "effectiveDate"]) }] };
    },
  );
}
