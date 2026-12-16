import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { CWClient } from "../services/cw-client.js";
import { formatResponse } from "../services/response-formatter.js";
import { DEFAULT_PAGE_SIZE } from "../constants.js";

const ListSchema = z.object({
  limit: z.number().int().min(1).max(100).default(DEFAULT_PAGE_SIZE),
  offset: z.number().int().min(0).default(0),
  conditions: z.string().optional().describe('CW filter: status/name="Open" or company/id=7'),
});

const IdSchema = z.object({ id: z.number().int().describe("Ticket ID") });

const CreateSchema = z.object({
  summary: z.string().describe("Ticket summary/title"),
  company: z.object({ id: z.number() }).describe("Company to assign ticket to"),
  board: z.object({ id: z.number() }).optional().describe("Service board"),
  status: z.object({ id: z.number() }).optional(),
  priority: z.object({ id: z.number() }).optional(),
  owner: z.object({ identifier: z.string() }).optional(),
  initialDescription: z.string().optional().describe("Initial ticket description"),
});

const UpdateSchema = z.object({
  id: z.number().int(),
  operations: z.array(z.object({
    op: z.enum(["replace", "add", "remove"]),
    path: z.string(),
    value: z.unknown().optional(),
  })),
});

const NotesListSchema = z.object({
  id: z.number().int().describe("Ticket ID"),
  limit: z.number().int().min(1).max(100).default(DEFAULT_PAGE_SIZE).optional(),
  offset: z.number().int().min(0).default(0).optional(),
});

const AddNoteSchema = z.object({
  id: z.number().int().describe("Ticket ID"),
  text: z.string().describe("Note content"),
  detailDescriptionFlag: z.boolean().default(false).optional(),
  internalAnalysisFlag: z.boolean().default(true).optional().describe("True = internal note"),
  resolutionFlag: z.boolean().default(false).optional(),
});

export function registerTicketTools(server: McpServer, client: CWClient): void {
  server.registerTool("cw_list_tickets", {
    title: "List Tickets", description: "List service tickets with optional filtering.",
    inputSchema: ListSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  }, async (params) => {
    const { limit, offset, conditions } = params;
    const page = Math.floor(offset / limit) + 1;
    const result = await client.get("/service/tickets", { pageSize: limit, page, conditions });
    if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
    return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "summary", "status", "priority", "company"]) }] };
  });

  server.registerTool("cw_get_ticket", {
    title: "Get Ticket", description: "Get a single ticket by ID with full details.",
    inputSchema: IdSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  }, async (params) => {
    const result = await client.get(`/service/tickets/${params.id}`);
    if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
    return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
  });

  server.registerTool("cw_create_ticket", {
    title: "Create Ticket", description: "Create a new service ticket. Requires summary and company.",
    inputSchema: CreateSchema,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  }, async (params) => {
    const result = await client.post("/service/tickets", params);
    if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
    return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
  });

  server.registerTool("cw_update_ticket", {
    title: "Update Ticket", description: "Update ticket fields with JSON Patch operations.",
    inputSchema: UpdateSchema,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  }, async (params) => {
    const result = await client.patch(`/service/tickets/${params.id}`, params.operations);
    if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
    return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
  });

  server.registerTool("cw_list_ticket_notes", {
    title: "List Ticket Notes", description: "List notes for a specific ticket.",
    inputSchema: NotesListSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  }, async (params) => {
    const { id, limit = DEFAULT_PAGE_SIZE, offset = 0 } = params;
    const page = Math.floor(offset / limit) + 1;
    const result = await client.get(`/service/tickets/${id}/notes`, { pageSize: limit, page });
    if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
    return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "text", "internalAnalysisFlag", "member", "dateCreated"]) }] };
  });

  server.registerTool("cw_add_ticket_note", {
    title: "Add Ticket Note", description: "Add a note to a ticket. Set internalAnalysisFlag=true for internal notes.",
    inputSchema: AddNoteSchema,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  }, async (params) => {
    const { id, ...body } = params;
    const result = await client.post(`/service/tickets/${id}/notes`, body);
    if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
    return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
  });
}
