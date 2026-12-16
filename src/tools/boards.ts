import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { CWClient } from "../services/cw-client.js";
import { formatResponse } from "../services/response-formatter.js";
import { DEFAULT_PAGE_SIZE } from "../constants.js";

const ListSchema = z.object({
  limit: z.number().int().min(1).max(100).default(DEFAULT_PAGE_SIZE),
  offset: z.number().int().min(0).default(0),
  conditions: z.string().optional().describe('CW filter: name="Service Board"'),
});

const BoardIdSchema = z.object({
  id: z.number().int().describe("Board ID"),
});

const BoardSubResourceSchema = z.object({
  id: z.number().int().describe("Board ID"),
  limit: z.number().int().min(1).max(100).default(DEFAULT_PAGE_SIZE).optional(),
  offset: z.number().int().min(0).default(0).optional(),
});

export function registerBoardTools(server: McpServer, client: CWClient): void {
  server.registerTool("cw_list_boards", {
    title: "List Boards", description: "List service boards with optional filtering.",
    inputSchema: ListSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  }, async (params) => {
    const { limit, offset, conditions } = params;
    const page = Math.floor(offset / limit) + 1;
    const result = await client.get("/service/boards", { pageSize: limit, page, conditions });
    if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
    return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "name"]) }] };
  });

  server.registerTool("cw_list_board_statuses", {
    title: "List Board Statuses", description: "List statuses available on a specific service board.",
    inputSchema: BoardSubResourceSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  }, async (params) => {
    const { id, limit = DEFAULT_PAGE_SIZE, offset = 0 } = params;
    const page = Math.floor(offset / limit) + 1;
    const result = await client.get(`/service/boards/${id}/statuses`, { pageSize: limit, page });
    if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
    return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "name"]) }] };
  });

  server.registerTool("cw_list_board_types", {
    title: "List Board Types", description: "List types available on a specific service board.",
    inputSchema: BoardSubResourceSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  }, async (params) => {
    const { id, limit = DEFAULT_PAGE_SIZE, offset = 0 } = params;
    const page = Math.floor(offset / limit) + 1;
    const result = await client.get(`/service/boards/${id}/types`, { pageSize: limit, page });
    if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
    return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "name"]) }] };
  });

  server.registerTool("cw_list_board_subtypes", {
    title: "List Board Subtypes", description: "List subtypes available on a specific service board.",
    inputSchema: BoardSubResourceSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  }, async (params) => {
    const { id, limit = DEFAULT_PAGE_SIZE, offset = 0 } = params;
    const page = Math.floor(offset / limit) + 1;
    const result = await client.get(`/service/boards/${id}/subtypes`, { pageSize: limit, page });
    if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
    return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "name"]) }] };
  });
}
