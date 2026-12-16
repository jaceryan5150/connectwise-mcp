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
  id: z.number().int().describe("ConnectWise project ID"),
});

const PhasesSchema = z.object({
  id: z.number().int().describe("Project ID"),
  limit: z.number().int().min(1).max(100).default(DEFAULT_PAGE_SIZE).optional(),
  offset: z.number().int().min(0).default(0).optional(),
});

const ProjectTicketsSchema = z.object({
  limit: z.number().int().min(1).max(100).default(DEFAULT_PAGE_SIZE).describe("Max results (1-100)"),
  offset: z.number().int().min(0).default(0).describe("Skip N results for pagination"),
  conditions: z.string().optional().describe('CW filter: project/id=5 or status/name="Open"'),
});

export function registerProjectTools(server: McpServer, client: CWClient): void {
  server.registerTool(
    "cw_list_projects",
    {
      title: "List Projects",
      description: "List projects with optional filtering. Supports CW conditions syntax for filtering by status, company, etc.",
      inputSchema: ListSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const { limit, offset, conditions } = params;
      const page = Math.floor(offset / limit) + 1;
      const result = await client.get("/project/projects", { pageSize: limit, page, conditions });
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "name", "status", "company"]) }] };
    },
  );

  server.registerTool(
    "cw_get_project",
    {
      title: "Get Project",
      description: "Get a single project by ID with full details.",
      inputSchema: IdSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const result = await client.get(`/project/projects/${params.id}`);
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );

  server.registerTool(
    "cw_list_project_phases",
    {
      title: "List Project Phases",
      description: "List phases for a specific project.",
      inputSchema: PhasesSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const { id, limit = DEFAULT_PAGE_SIZE, offset = 0 } = params;
      const page = Math.floor(offset / limit) + 1;
      const result = await client.get(`/project/projects/${id}/phases`, { pageSize: limit, page });
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "description", "scheduledStart", "scheduledEnd"]) }] };
    },
  );

  server.registerTool(
    "cw_list_project_tickets",
    {
      title: "List Project Tickets",
      description: "List project tickets with optional filtering. Use conditions to filter by projectId, status, etc.",
      inputSchema: ProjectTicketsSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const { limit, offset, conditions } = params;
      const page = Math.floor(offset / limit) + 1;
      const result = await client.get("/project/tickets", { pageSize: limit, page, conditions });
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "summary", "status", "project", "phase"]) }] };
    },
  );
}
