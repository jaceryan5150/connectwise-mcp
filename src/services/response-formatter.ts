import { RESPONSE_CHARACTER_LIMIT } from "../constants.js";

const MAX_LIST_DISPLAY = 20;

export function formatList(
  items: Record<string, unknown>[],
  columns: string[],
  charLimit: number = RESPONSE_CHARACTER_LIMIT,
): string {
  if (!items.length) {
    return "No results found.";
  }

  const displayItems = items.slice(0, MAX_LIST_DISPLAY);

  // Header
  const header = `| ${columns.join(" | ")} |`;
  const separator = `| ${columns.map(() => "---").join(" | ")} |`;

  // Rows
  const rows = displayItems.map((item) => {
    const cells = columns.map((col) => {
      const val = item[col];
      if (val === null || val === undefined) return "";
      if (typeof val === "object" && "name" in (val as Record<string, unknown>)) {
        return String((val as Record<string, unknown>).name);
      }
      return String(val);
    });
    return `| ${cells.join(" | ")} |`;
  });

  let result = [header, separator, ...rows].join("\n");

  if (items.length > MAX_LIST_DISPLAY) {
    result += `\n\n*Showing ${MAX_LIST_DISPLAY} of ${items.length}. Use offset to paginate.*`;
  }

  return truncate(result, charLimit);
}

export function formatEntity(
  data: unknown,
  charLimit: number = RESPONSE_CHARACTER_LIMIT,
): string {
  const json = JSON.stringify(data, null, 2);
  return truncate(json, charLimit);
}

export function formatResponse(
  data: unknown,
  columns?: string[],
  charLimit: number = RESPONSE_CHARACTER_LIMIT,
): string {
  if (Array.isArray(data)) {
    const cols = columns ?? (data.length > 0 ? Object.keys(data[0] as Record<string, unknown>).slice(0, 6) : []);
    return formatList(data as Record<string, unknown>[], cols, charLimit);
  }
  return formatEntity(data, charLimit);
}

function truncate(text: string, limit: number): string {
  if (text.length <= limit) return text;
  return text.slice(0, limit) + "\n\n... (response truncated at " + limit + " characters)";
}
