#!/usr/bin/env node
/**
 * ConnectWise MCP Server v3.0
 *
 * 73-tool MCP server for ConnectWise Manage API.
 * Rate limiting, retry with backoff, circuit breaker.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CWClient } from "./services/cw-client.js";
import type { CWConfig } from "./types.js";

// Tool registrations
import { registerCompanyTools } from "./tools/companies.js";
import { registerContactTools } from "./tools/contacts.js";
import { registerTicketTools } from "./tools/tickets.js";
import { registerTimeEntryTools } from "./tools/time-entries.js";
import { registerAgreementTools } from "./tools/agreements.js";
import { registerConfigurationTools } from "./tools/configurations.js";
import { registerMemberTools } from "./tools/members.js";
import { registerBoardTools } from "./tools/boards.js";
import { registerActivityTools } from "./tools/activities.js";
import { registerProjectTools } from "./tools/projects.js";
import { registerOpportunityTools } from "./tools/opportunities.js";
import { registerSchedulingTools } from "./tools/scheduling.js";
import { registerInvoicingTools } from "./tools/invoicing.js";
import { registerProcurementTools } from "./tools/procurement.js";
import { registerDocumentTools } from "./tools/documents.js";
import { registerWorkflowTools } from "./tools/workflows.js";
import { registerCallbackTools } from "./tools/callbacks.js";
import { registerSurveyTools } from "./tools/surveys.js";
import { registerSystemTools } from "./tools/system.js";

function loadConfig(): CWConfig {
  const required = ["CW_COMPANY_ID", "CW_PUBLIC_KEY", "CW_PRIVATE_KEY", "CW_CLIENT_ID", "CW_SITE_URL"];
  const missing = required.filter((v) => !process.env[v]);
  if (missing.length > 0) {
    console.error(`ERROR: Missing required environment variables: ${missing.join(", ")}`);
    console.error("See .env.example for required configuration.");
    process.exit(1);
  }

  return {
    companyId: process.env.CW_COMPANY_ID!,
    publicKey: process.env.CW_PUBLIC_KEY!,
    privateKey: process.env.CW_PRIVATE_KEY!,
    clientId: process.env.CW_CLIENT_ID!,
    siteUrl: process.env.CW_SITE_URL!,
  };
}

async function main(): Promise<void> {
  const config = loadConfig();
  const client = new CWClient(config);
  const server = new McpServer({
    name: "connectwise",
    version: "3.0.0",
  });

  // Register all 19 tool modules (73 tools total)
  registerCompanyTools(server, client);
  registerContactTools(server, client);
  registerTicketTools(server, client);
  registerTimeEntryTools(server, client);
  registerAgreementTools(server, client);
  registerConfigurationTools(server, client);
  registerMemberTools(server, client);
  registerBoardTools(server, client);
  registerActivityTools(server, client);
  registerProjectTools(server, client);
  registerOpportunityTools(server, client);
  registerSchedulingTools(server, client);
  registerInvoicingTools(server, client);
  registerProcurementTools(server, client);
  registerDocumentTools(server, client);
  registerWorkflowTools(server, client);
  registerCallbackTools(server, client);
  registerSurveyTools(server, client);
  registerSystemTools(server, client);

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
