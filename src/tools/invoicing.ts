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
  id: z.number().int().describe("ConnectWise invoice ID"),
});

const CreateSchema = z.object({
  billingLogId: z.number().int().optional().describe("Billing log ID to invoice"),
  ticketId: z.number().int().optional().describe("Ticket ID to invoice"),
  projectId: z.number().int().optional().describe("Project ID to invoice"),
  agreementId: z.number().int().optional().describe("Agreement ID to invoice"),
});

export function registerInvoicingTools(server: McpServer, client: CWClient): void {
  server.registerTool(
    "cw_list_invoices",
    {
      title: "List Invoices",
      description: "List invoices with optional filtering. Supports CW conditions syntax for filtering by status, date, company, etc.",
      inputSchema: ListSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const { limit, offset, conditions } = params;
      const page = Math.floor(offset / limit) + 1;
      const result = await client.get("/finance/invoices", { pageSize: limit, page, conditions });
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "invoiceNumber", "status", "total", "company"]) }] };
    },
  );

  server.registerTool(
    "cw_get_invoice",
    {
      title: "Get Invoice",
      description: "Get a single invoice by ID with full details.",
      inputSchema: IdSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const result = await client.get(`/finance/invoices/${params.id}`);
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );

  server.registerTool(
    "cw_create_invoice",
    {
      title: "Create Invoice",
      description: "Create a new invoice. Provide a billing log, ticket, project, or agreement ID to generate the invoice from.",
      inputSchema: CreateSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    async (params) => {
      const result = await client.post("/finance/invoices", params);
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );

  server.registerTool(
    "cw_void_invoice",
    {
      title: "Void Invoice",
      description: "Void an existing invoice. This action cannot be undone.",
      inputSchema: IdSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    async (params) => {
      const result = await client.post(`/finance/invoices/${params.id}/void`, {});
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );
}
