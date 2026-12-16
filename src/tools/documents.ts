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
  id: z.number().int().describe("ConnectWise document ID"),
});

const UploadSchema = z.object({
  title: z.string().describe("Document title"),
  fileName: z.string().describe("File name with extension (e.g. report.pdf)"),
  content: z.string().describe("File content as base64-encoded string"),
  recordType: z.string().optional().describe("Record type to associate with (e.g. Ticket, Company)"),
  recordId: z.number().int().optional().describe("Record ID to associate the document with"),
});

export function registerDocumentTools(server: McpServer, client: CWClient): void {
  server.registerTool(
    "cw_list_documents",
    {
      title: "List Documents",
      description: "List documents with optional filtering. Supports CW conditions syntax.",
      inputSchema: ListSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const { limit, offset, conditions } = params;
      const page = Math.floor(offset / limit) + 1;
      const result = await client.get("/system/documents", { pageSize: limit, page, conditions });
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "title", "fileName", "recordType", "recordId"]) }] };
    },
  );

  server.registerTool(
    "cw_get_document",
    {
      title: "Get Document",
      description: "Get a single document by ID with full metadata.",
      inputSchema: IdSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const result = await client.get(`/system/documents/${params.id}`);
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );

  server.registerTool(
    "cw_upload_document",
    {
      title: "Upload Document",
      description: "Upload a document to ConnectWise. Content must be base64-encoded. Optionally associate with a record (ticket, company, etc.).",
      inputSchema: UploadSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    async (params) => {
      const result = await client.post("/system/documents", params);
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );
}
