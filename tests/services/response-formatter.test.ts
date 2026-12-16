import { describe, it, expect } from "vitest";
import { formatResponse, formatList, formatEntity } from "../../src/services/response-formatter.js";

describe("formatResponse", () => {
  it("formats a list as markdown table", () => {
    const data = [
      { id: 1, name: "Acme Corp", status: "Active" },
      { id: 2, name: "Harvard", status: "Active" },
    ];
    const result = formatList(data, ["id", "name", "status"]);
    expect(result).toContain("| id | name | status |");
    expect(result).toContain("| 1 | Acme Corp | Active |");
    expect(result).toContain("| 2 | Harvard | Active |");
  });

  it("truncates list beyond 20 items with count", () => {
    const data = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, name: `Company ${i + 1}` }));
    const result = formatList(data, ["id", "name"]);
    expect(result).toContain("Showing 20 of 30");
  });

  it("formats single entity as JSON", () => {
    const data = { id: 1, name: "Acme Corp", status: { name: "Active" } };
    const result = formatEntity(data);
    expect(result).toContain('"id": 1');
    expect(result).toContain('"name": "Acme Corp"');
  });

  it("truncates at character limit", () => {
    const data = { longField: "x".repeat(30000) };
    const result = formatEntity(data, 25000);
    expect(result.length).toBeLessThanOrEqual(25100); // some overhead for truncation message
    expect(result).toContain("truncated");
  });

  it("handles empty list", () => {
    const result = formatList([], ["id", "name"]);
    expect(result).toContain("No results");
  });
});
