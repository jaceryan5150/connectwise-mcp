import { describe, it, expect } from "vitest";
import { registerTimeEntryTools } from "../../src/tools/time-entries.js";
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

describe("time entry tools", () => {
  it("registers 5 tools without error", () => {
    const { server, tools } = captureTools();
    const client = createMockClient();
    expect(() => registerTimeEntryTools(server as any, client as any)).not.toThrow();
    expect(tools.size).toBe(5);
  });

  it("cw_list_time_entries hits GET /time/entries and returns a formatted table", async () => {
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
              id: 55,
              chargeToId: 1234,
              member: { identifier: "jsmith", name: "J. Smith" },
              actualHours: 1.5,
              notes: "Fixed the mail flow",
              timeStart: "2026-08-10T09:00:00Z",
            },
          ],
        } as CWResponse;
      }) as any,
    });

    registerTimeEntryTools(server as any, client as any);
    const handler = tools.get("cw_list_time_entries");
    expect(handler).toBeDefined();

    const result = await handler!({ limit: 25, offset: 0 });

    // Endpoint + pagination translation (offset 0, limit 25 -> page 1)
    expect(capturedPath).toBe("/time/entries");
    expect(capturedParams).toMatchObject({ pageSize: 25, page: 1 });

    // Formatted markdown table with the selected columns; nested {name} unwrapped
    const text = result.content[0].text;
    expect(text).toContain("| id | chargeToId | member | actualHours | notes | timeStart |");
    expect(text).toContain("55");
    expect(text).toContain("1234");
    expect(text).toContain("J. Smith");
    expect(text).toContain("Fixed the mail flow");
  });
});
