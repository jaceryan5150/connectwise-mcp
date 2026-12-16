import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { CWClient } from "../services/cw-client.js";
import { formatResponse } from "../services/response-formatter.js";
import { DEFAULT_PAGE_SIZE } from "../constants.js";

const EmptySchema = z.object({});

const ListSchema = z.object({
  limit: z.number().int().min(1).max(100).default(DEFAULT_PAGE_SIZE).describe("Max results (1-100)"),
  offset: z.number().int().min(0).default(0).describe("Skip N results for pagination"),
  conditions: z.string().optional().describe("CW filter conditions"),
});

export function registerSystemTools(server: McpServer, client: CWClient): void {
  server.registerTool(
    "cw_health_check",
    {
      title: "Health Check",
      description: "Verify ConnectWise API connectivity and authentication. Returns connection status.",
      inputSchema: EmptySchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async () => {
      const result = await client.get("/system/info");
      if (!result.success) {
        return { content: [{ type: "text" as const, text: `Health check FAILED: ${result.error ?? "Unknown error"}` }] };
      }
      return { content: [{ type: "text" as const, text: "Health check OK: ConnectWise API is reachable and authenticated." }] };
    },
  );

  server.registerTool(
    "cw_api_info",
    {
      title: "API Info",
      description: "Get ConnectWise system information including version, API version, and timezone.",
      inputSchema: EmptySchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async () => {
      const result = await client.get("/system/info");
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );

  server.registerTool(
    "cw_list_work_types",
    {
      title: "List Work Types",
      description: "List available work types for time entries.",
      inputSchema: ListSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const { limit, offset, conditions } = params;
      const page = Math.floor(offset / limit) + 1;
      const result = await client.get("/time/workTypes", { pageSize: limit, page, conditions });
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "name", "billTime", "inactiveFlag"]) }] };
    },
  );

  server.registerTool(
    "cw_list_work_roles",
    {
      title: "List Work Roles",
      description: "List available work roles for time entries.",
      inputSchema: ListSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const { limit, offset, conditions } = params;
      const page = Math.floor(offset / limit) + 1;
      const result = await client.get("/time/workRoles", { pageSize: limit, page, conditions });
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "name", "inactiveFlag"]) }] };
    },
  );
}
