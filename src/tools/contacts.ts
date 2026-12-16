import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { CWClient } from "../services/cw-client.js";
import { formatResponse } from "../services/response-formatter.js";
import { DEFAULT_PAGE_SIZE } from "../constants.js";

const ListSchema = z.object({
  limit: z.number().int().min(1).max(100).default(DEFAULT_PAGE_SIZE).describe("Max results (1-100)"),
  offset: z.number().int().min(0).default(0).describe("Skip N results for pagination"),
  conditions: z.string().optional().describe('CW filter: company/id=7 or firstName="John"'),
});

const IdSchema = z.object({
  id: z.number().int().describe("ConnectWise contact ID"),
});

const CreateSchema = z.object({
  firstName: z.string().describe("Contact first name"),
  lastName: z.string().describe("Contact last name"),
  company: z.object({ id: z.number() }).describe("Company to associate contact with"),
  email: z.string().optional().describe("Contact email address"),
  phone: z.string().optional().describe("Contact phone number"),
  title: z.string().optional().describe("Contact job title"),
  type: z.object({ id: z.number() }).optional().describe("Contact type"),
});

const UpdateSchema = z.object({
  id: z.number().int().describe("Contact ID to update"),
  operations: z.array(z.object({
    op: z.enum(["replace", "add", "remove"]),
    path: z.string(),
    value: z.unknown().optional(),
  })).describe("JSON Patch operations"),
});

export function registerContactTools(server: McpServer, client: CWClient): void {
  server.registerTool(
    "cw_list_contacts",
    {
      title: "List Contacts",
      description: "List contacts with optional filtering. Supports CW conditions syntax for filtering by company, name, etc.",
      inputSchema: ListSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const { limit, offset, conditions } = params;
      const page = Math.floor(offset / limit) + 1;
      const result = await client.get("/company/contacts", { pageSize: limit, page, conditions });
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data, ["id", "firstName", "lastName", "email", "company"]) }] };
    },
  );

  server.registerTool(
    "cw_get_contact",
    {
      title: "Get Contact",
      description: "Get a single contact by ID with full details.",
      inputSchema: IdSchema,
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const result = await client.get(`/company/contacts/${params.id}`);
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );

  server.registerTool(
    "cw_create_contact",
    {
      title: "Create Contact",
      description: "Create a new contact. Requires firstName, lastName, and company.",
      inputSchema: CreateSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    async (params) => {
      const result = await client.post("/company/contacts", params);
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );

  server.registerTool(
    "cw_update_contact",
    {
      title: "Update Contact",
      description: "Update a contact using JSON Patch operations. Example: [{op: 'replace', path: '/email', value: 'new@email.com'}]",
      inputSchema: UpdateSchema,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    async (params) => {
      const result = await client.patch(`/company/contacts/${params.id}`, params.operations);
      if (!result.success) return { content: [{ type: "text" as const, text: result.error ?? "Unknown error" }] };
      return { content: [{ type: "text" as const, text: formatResponse(result.data) }] };
    },
  );
}
