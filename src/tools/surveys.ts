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

const ResultsSchema = z.object({
  id: z.number().int().describe("ConnectWise survey ID"),
  limit: z.number().int().min(1).max(100).default(DEFAULT_PAGE_SIZE).optional().describe("Max results (1-100)"),
  offset: z.number().int().min(0).default(0).optional().describe("Skip N results for pagination"),
});

export function registerSurveyTools(server: McpServer, client: CWClient): void {
  server.registerTool(
    "cw_list_surveys",
    {
      title: "List Surveys",
      description: "List service surveys with optional filtering.",
      inputSchema: ListSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const { limit, offset, conditions } = params;
      const page = Math.floor(offset / limit) + 1;
      const result = await client.get("/service/surveys", { pageSize: limit, page, conditions });
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "name", "inactiveFlag"]) }] };
    },
  );

  server.registerTool(
    "cw_get_survey_results",
    {
      title: "Get Survey Results",
      description: "Get results for a specific survey by ID with pagination.",
      inputSchema: ResultsSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const { id, limit = DEFAULT_PAGE_SIZE, offset = 0 } = params;
      const page = Math.floor(offset / limit) + 1;
      const result = await client.get(`/service/surveys/${id}/results`, { pageSize: limit, page });
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "ticketId", "surveyId", "contact", "results"]) }] };
    },
  );
}
