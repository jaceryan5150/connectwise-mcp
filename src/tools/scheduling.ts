import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { CWClient } from "../services/cw-client.js";
import { formatResponse } from "../services/response-formatter.js";
import { DEFAULT_PAGE_SIZE } from "../constants.js";

const ListEntriesSchema = z.object({
  limit: z.number().int().min(1).max(100).default(DEFAULT_PAGE_SIZE).describe("Max results (1-100)"),
  offset: z.number().int().min(0).default(0).describe("Skip N results for pagination"),
  conditions: z.string().optional().describe('CW filter: member/identifier="jsmith" or dateStart>=[2026-03-24]'),
});

const IdSchema = z.object({
  id: z.number().int().describe("ConnectWise schedule entry ID"),
});

const CreateEntrySchema = z.object({
  objectId: z.number().int().describe("ID of the object being scheduled (ticket, activity, etc.)"),
  type: z.object({ id: z.number() }).describe("Schedule type"),
  member: z.object({ identifier: z.string() }).describe("Member to schedule for"),
  dateStart: z.string().describe("Start date/time (ISO 8601)"),
  dateEnd: z.string().describe("End date/time (ISO 8601)"),
  status: z.object({ id: z.number() }).optional().describe("Schedule status"),
  reminder: z.object({ id: z.number() }).optional().describe("Reminder setting"),
  span: z.object({ id: z.number() }).optional().describe("Schedule span"),
  notes: z.string().optional().describe("Schedule entry notes"),
});

const ListCalendarsSchema = z.object({
  limit: z.number().int().min(1).max(100).default(DEFAULT_PAGE_SIZE).describe("Max results (1-100)"),
  offset: z.number().int().min(0).default(0).describe("Skip N results for pagination"),
  conditions: z.string().optional().describe('CW filter: name="Default"'),
});

export function registerSchedulingTools(server: McpServer, client: CWClient): void {
  server.registerTool(
    "cw_list_schedule_entries",
    {
      title: "List Schedule Entries",
      description: "List schedule entries with optional filtering. Supports CW conditions syntax for filtering by member, date, type, etc.",
      inputSchema: ListEntriesSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const { limit, offset, conditions } = params;
      const page = Math.floor(offset / limit) + 1;
      const result = await client.get("/schedule/entries", { pageSize: limit, page, conditions });
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "objectId", "type", "member", "dateStart", "dateEnd"]) }] };
    },
  );

  server.registerTool(
    "cw_get_schedule_entry",
    {
      title: "Get Schedule Entry",
      description: "Get a single schedule entry by ID with full details.",
      inputSchema: IdSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const result = await client.get(`/schedule/entries/${params.id}`);
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );

  server.registerTool(
    "cw_create_schedule_entry",
    {
      title: "Create Schedule Entry",
      description: "Create a new schedule entry. Requires objectId, type, member, dateStart, and dateEnd.",
      inputSchema: CreateEntrySchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    async (params) => {
      const result = await client.post("/schedule/entries", params);
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );

  server.registerTool(
    "cw_list_calendar_entries",
    {
      title: "List Calendar Entries",
      description: "List schedule calendars with optional filtering.",
      inputSchema: ListCalendarsSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const { limit, offset, conditions } = params;
      const page = Math.floor(offset / limit) + 1;
      const result = await client.get("/schedule/calendars", { pageSize: limit, page, conditions });
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "name", "mondayStartTime", "mondayEndTime"]) }] };
    },
  );
}
