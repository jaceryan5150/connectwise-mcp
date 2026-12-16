# ConnectWise MCP Server

MCP server for ConnectWise Manage API with 73 tools, rate limiting, retry with exponential backoff, and circuit breaker.

## Setup

```bash
npm install
cp .env.example .env
# Edit .env with your CW credentials
npm run build
```

## Usage

Add to Claude Desktop config:

```json
{
  "mcpServers": {
    "connectwise": {
      "command": "node",
      "args": ["/path/to/cw-mcp-server/dist/index.js"],
      "env": {
        "CW_COMPANY_ID": "...",
        "CW_PUBLIC_KEY": "...",
        "CW_PRIVATE_KEY": "...",
        "CW_CLIENT_ID": "...",
        "CW_SITE_URL": "https://your-instance.connectwise.com/v4_6_release/apis/3.0"
      }
    }
  }
}
```

## Development

```bash
npm run dev         # Hot reload
npm test            # Run tests
npm run test:watch  # Watch mode
npm run build       # Compile TypeScript
```

## Tools (73 total)

| Domain | Tools | Type |
|--------|-------|------|
| Companies | 5 | Read + Write |
| Contacts | 4 | Read + Write |
| Tickets | 6 | Read + Write |
| Time Entries | 5 | Read + Write + Delete |
| Agreements | 4 | Read |
| Configurations | 4 | Read + Write |
| Members | 2 | Read |
| Boards | 4 | Read |
| Activities | 3 | Read + Write |
| Projects | 4 | Read |
| Opportunities | 4 | Read + Write |
| Scheduling | 4 | Read + Write |
| Invoicing | 4 | Read + Write |
| Procurement | 4 | Read |
| Documents | 3 | Read + Write |
| Workflows | 3 | Read + Write |
| Callbacks | 4 | Read + Write + Delete |
| Surveys | 2 | Read |
| System | 4 | Read |

## Reliability

- **Rate Limiting:** Token bucket, 80 req/min (CW limit is ~100)
- **Retry:** Exponential backoff on 429/5xx, max 3 retries (1s -> 2s -> 4s)
- **Circuit Breaker:** Opens after 5 consecutive failures, half-opens after 30s

All three live in the resilient HTTP client — [`src/services/cw-client.ts`](src/services/cw-client.ts) — which every one of the 73 tools calls through.

## License

MIT — see [LICENSE](LICENSE).
