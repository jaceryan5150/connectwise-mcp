import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { CWClient } from "../services/cw-client.js";
import { formatResponse } from "../services/response-formatter.js";
import { DEFAULT_PAGE_SIZE } from "../constants.js";

const ListSchema = z.object({
  limit: z.number().int().min(1).max(100).default(DEFAULT_PAGE_SIZE),
  offset: z.number().int().min(0).default(0),
  conditions: z.string().optional().describe('CW filter: identifier="jsmith" or firstName="John"'),
});

const IdSchema = z.object({ id: z.number().int().describe("Member ID") });

export function registerMemberTools(server: McpServer, client: CWClient): void {
  server.registerTool("cw_list_members", {
    title: "List Members", description: "List system members with optional filtering.",
    inputSchema: ListSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  }, async (params) => {
    const { limit, offset, conditions } = params;
    const page = Math.floor(offset / limit) + 1;
    const result = await client.get("/system/members", { pageSize: limit, page, conditions });
    if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
    return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "identifier", "firstName", "lastName"]) }] };
  });

  server.registerTool("cw_get_member", {
    title: "Get Member", description: "Get a single member by ID with full details.",
    inputSchema: IdSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
  }, async (params) => {
    const result = await client.get(`/system/members/${params.id}`);
    if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
    return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
  });
}
