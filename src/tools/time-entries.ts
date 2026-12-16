import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { CWClient } from "../services/cw-client.js";
import { formatResponse } from "../services/response-formatter.js";
import { DEFAULT_PAGE_SIZE } from "../constants.js";

const ListSchema = z.object({
  limit: z.number().int().min(1).max(100).default(DEFAULT_PAGE_SIZE),
  offset: z.number().int().min(0).default(0),
  conditions: z.string().optional().describe('Filter: member/identifier="jsmith" or chargeToId=12345'),
});

const IdSchema = z.object({ id: z.number().int().describe("Time entry ID") });

const CreateSchema = z.object({
  chargeToId: z.number().int().describe("Ticket ID or charge code ID to log time against"),
  chargeToType: z.enum(["ServiceTicket", "ProjectTicket", "ChargeCode", "Activity"]).default("ServiceTicket"),
  actualHours: z.number().min(0.01).describe("Hours worked (e.g. 1.5)"),
  timeStart: z.string().optional().describe("ISO 8601 start time"),
  timeEnd: z.string().optional().describe("ISO 8601 end time"),
  notes: z.string().optional().describe("Time entry notes/description"),
  member: z.object({ identifier: z.string() }).optional().describe("Member who worked (default: API user)"),
  workType: z.object({ id: z.number() }).optional().describe("Work type"),
  workRole: z.object({ id: z.number() }).optional().describe("Work role"),
  billableOption: z.enum(["Billable", "DoNotBill", "NoCharge", "NoDefault"]).optional(),
});

const UpdateSchema = z.object({
  id: z.number().int(),
  operations: z.array(z.object({
    op: z.enum(["replace", "add", "remove"]),
    path: z.string(),
    value: z.unknown().optional(),
  })),
});

const DeleteSchema = z.object({
  id: z.number().int().describe("Time entry ID to delete"),
});

export function registerTimeEntryTools(server: McpServer, client: CWClient): void {
  server.registerTool("cw_list_time_entries", {
    title: "List Time Entries", description: "List time entries with optional filtering by member, date, ticket, etc.",
    inputSchema: ListSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  }, async (params) => {
    const { limit, offset, conditions } = params;
    const page = Math.floor(offset / limit) + 1;
    const result = await client.get("/time/entries", { pageSize: limit, page, conditions });
    if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
    return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "chargeToId", "member", "actualHours", "notes", "timeStart"]) }] };
  });

  server.registerTool("cw_get_time_entry", {
    title: "Get Time Entry", description: "Get a single time entry by ID.",
    inputSchema: IdSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  }, async (params) => {
    const result = await client.get(`/time/entries/${params.id}`);
    if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
    return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
  });

  server.registerTool("cw_create_time_entry", {
    title: "Create Time Entry", description: "Log time against a ticket, project, or charge code.",
    inputSchema: CreateSchema,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  }, async (params) => {
    const result = await client.post("/time/entries", params);
    if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
    return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
  });

  server.registerTool("cw_update_time_entry", {
    title: "Update Time Entry", description: "Update a time entry with JSON Patch operations.",
    inputSchema: UpdateSchema,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  }, async (params) => {
    const result = await client.patch(`/time/entries/${params.id}`, params.operations);
    if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
    return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
  });

  server.registerTool("cw_delete_time_entry", {
    title: "Delete Time Entry", description: "Delete a time entry by ID. This is destructive and cannot be undone.",
    inputSchema: DeleteSchema,
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true },
  }, async (params) => {
    const result = await client.delete(`/time/entries/${params.id}`);
    if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
    return { content: [{ type: "text" as const, text: `Time entry ${params.id} deleted.` }] };
  });
}
