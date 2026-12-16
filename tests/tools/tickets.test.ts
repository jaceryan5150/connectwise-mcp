import { describe, it, expect } from "vitest";
import { registerTicketTools } from "../../src/tools/tickets.js";
import { createMockClient } from "../helpers.js";
import type { CWResponse } from "../../src/types.js";

type ToolHandler = (params: Record<string, unknown>) => Promise<{
  content: Array<{ type: string; text: string }>;
}>;

/** Minimal server stub that captures registered tool handlers by name. */
function captureTools() {
  const tools = new Map<string, ToolHandler>();
  const server = {
    registerTool: (name: string, _config: unknown, handler: ToolHandler) => {
      tools.set(name, handler);
    },
  };
  return { server, tools };
}

describe("ticket tools", () => {
  it("registers 6 tools without error", () => {
    const { server, tools } = captureTools();
    const client = createMockClient();
    expect(() => registerTicketTools(server as any, client as any)).not.toThrow();
    expect(tools.size).toBe(6);
  });

  it("cw_list_tickets hits GET /service/tickets and returns a formatted table", async () => {
    const { server, tools } = captureTools();

    let capturedPath = "";
    let capturedParams: Record<string, unknown> | undefined;
    const client = createMockClient({
      get: (async (path: string, params: Record<string, unknown>) => {
        capturedPath = path;
        capturedParams = params;
        return {
          success: true,
          data: [
            {
              id: 101,
              summary: "Server down",
              status: { name: "Open" },
              priority: { name: "High" },
              company: { name: "Acme" },
            },
          ],
        } as CWResponse;
      }) as any,
    });

    registerTicketTools(server as any, client as any);
    const handler = tools.get("cw_list_tickets");
    expect(handler).toBeDefined();

    const result = await handler!({ limit: 25, offset: 0 });

    // Endpoint + pagination translation (offset 0, limit 25 -> page 1)
    expect(capturedPath).toBe("/service/tickets");
    expect(capturedParams).toMatchObject({ pageSize: 25, page: 1 });

    // Formatted markdown table with the selected columns; nested {name} unwrapped
    const text = result.content[0].text;
    expect(text).toContain("| id | summary | status | priority | company |");
    expect(text).toContain("101");
    expect(text).toContain("Server down");
    expect(text).toContain("Open");
    expect(text).toContain("Acme");
  });
});
