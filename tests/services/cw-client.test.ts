import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { CWClient } from "../../src/services/cw-client.js";
import type { CWConfig } from "../../src/types.js";

const TEST_CONFIG: CWConfig = {
  companyId: "TestCo",
  publicKey: "pubkey123",
  privateKey: "privkey456",
  clientId: "client-uuid",
  siteUrl: "https://api.example.com/v4_6_release/apis/3.0",
};

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("CWClient", () => {
  describe("auth", () => {
    it("sends correct Basic auth header and clientId", async () => {
      let capturedHeaders: Record<string, string> = {};

      server.use(
        http.get("https://api.example.com/v4_6_release/apis/3.0/company/companies", ({ request }) => {
          capturedHeaders = {
            authorization: request.headers.get("Authorization") || "",
            clientId: request.headers.get("clientId") || "",
            contentType: request.headers.get("Content-Type") || "",
          };
          return HttpResponse.json([]);
        }),
      );

      const client = new CWClient(TEST_CONFIG);
      await client.get("/company/companies");

      const expectedAuth = "Basic " + Buffer.from("TestCo+pubkey123:privkey456").toString("base64");
      expect(capturedHeaders.authorization).toBe(expectedAuth);
      expect(capturedHeaders.clientId).toBe("client-uuid");
      expect(capturedHeaders.contentType).toBe("application/json");
    });
  });

  describe("get", () => {
    it("returns parsed JSON on success", async () => {
      server.use(
        http.get("https://api.example.com/v4_6_release/apis/3.0/company/companies", () => {
          return HttpResponse.json([{ id: 1, name: "Acme" }]);
        }),
      );

      const client = new CWClient(TEST_CONFIG);
      const result = await client.get("/company/companies");

      expect(result.success).toBe(true);
      expect(result.data).toEqual([{ id: 1, name: "Acme" }]);
    });

    it("passes query params", async () => {
      let capturedUrl = "";

      server.use(
        http.get("https://api.example.com/v4_6_release/apis/3.0/service/tickets", ({ request }) => {
          capturedUrl = request.url;
          return HttpResponse.json([]);
        }),
      );

      const client = new CWClient(TEST_CONFIG);
      await client.get("/service/tickets", { pageSize: 10, page: 2, conditions: 'status/name="Open"' });

      const url = new URL(capturedUrl);
      expect(url.searchParams.get("pageSize")).toBe("10");
      expect(url.searchParams.get("page")).toBe("2");
      expect(url.searchParams.get("conditions")).toBe('status/name="Open"');
    });

    it("returns structured error on 404", async () => {
      server.use(
        http.get("https://api.example.com/v4_6_release/apis/3.0/service/tickets/99999", () => {
          return HttpResponse.json({ message: "Ticket not found" }, { status: 404 });
        }),
      );

      const client = new CWClient(TEST_CONFIG);
      const result = await client.get("/service/tickets/99999");

      expect(result.success).toBe(false);
      expect(result.status).toBe(404);
      expect(result.error).toContain("404");
    });

    it("returns structured error on 401", async () => {
      server.use(
        http.get("https://api.example.com/v4_6_release/apis/3.0/company/companies", () => {
          return HttpResponse.json({ message: "Authentication failed" }, { status: 401 });
        }),
      );

      const client = new CWClient(TEST_CONFIG);
      const result = await client.get("/company/companies");

      expect(result.success).toBe(false);
      expect(result.status).toBe(401);
    });
  });

  describe("post", () => {
    it("sends JSON body and returns created entity", async () => {
      let capturedBody: unknown;

      server.use(
        http.post("https://api.example.com/v4_6_release/apis/3.0/service/tickets", async ({ request }) => {
          capturedBody = await request.json();
          return HttpResponse.json({ id: 100, summary: "New ticket" }, { status: 201 });
        }),
      );

      const client = new CWClient(TEST_CONFIG);
      const result = await client.post("/service/tickets", { summary: "New ticket", company: { id: 7 } });

      expect(result.success).toBe(true);
      expect(result.data).toEqual({ id: 100, summary: "New ticket" });
      expect(capturedBody).toEqual({ summary: "New ticket", company: { id: 7 } });
    });
  });

  describe("patch", () => {
    it("sends PATCH with partial body", async () => {
      server.use(
        http.patch("https://api.example.com/v4_6_release/apis/3.0/service/tickets/42", () => {
          return HttpResponse.json({ id: 42, status: { name: "Closed" } });
        }),
      );

      const client = new CWClient(TEST_CONFIG);
      const result = await client.patch("/service/tickets/42", [{ op: "replace", path: "/status", value: { name: "Closed" } }]);

      expect(result.success).toBe(true);
    });
  });

  describe("delete", () => {
    it("returns success on 204", async () => {
      server.use(
        http.delete("https://api.example.com/v4_6_release/apis/3.0/time/entries/99", () => {
          return new HttpResponse(null, { status: 204 });
        }),
      );

      const client = new CWClient(TEST_CONFIG);
      const result = await client.delete("/time/entries/99");

      expect(result.success).toBe(true);
    });
  });

  describe("rate limiter", () => {
    it("allows requests within rate limit", async () => {
      server.use(
        http.get("https://api.example.com/v4_6_release/apis/3.0/test", () => {
          return HttpResponse.json({ ok: true });
        }),
      );

      const client = new CWClient(TEST_CONFIG);

      // 5 rapid requests should all succeed without delay
      const results = await Promise.all(
        Array.from({ length: 5 }, () => client.get("/test")),
      );
      expect(results.every((r) => r.success)).toBe(true);
    });

    it("queues requests when bucket is empty", async () => {
      let requestCount = 0;

      server.use(
        http.get("https://api.example.com/v4_6_release/apis/3.0/test", () => {
          requestCount++;
          return HttpResponse.json({ ok: true });
        }),
      );

      // Use 120/min rate (2 tokens/sec) with only 2 initial tokens
      // First 2 requests use available tokens instantly, 3rd waits ~500ms for refill
      const client = new CWClient(TEST_CONFIG, {
        rateLimitPerMinute: 120,
        rateLimitInitialTokens: 2,
      });

      const start = Date.now();
      // Fire 3 requests — 2 go immediately, 3rd waits for refill (~500ms)
      const results = await Promise.all(
        Array.from({ length: 3 }, () => client.get("/test")),
      );
      const elapsed = Date.now() - start;

      expect(results.every((r) => r.success)).toBe(true);
      expect(requestCount).toBe(3);
      // 3rd request should have waited for a token refill (~500ms at 2 tokens/sec)
      expect(elapsed).toBeGreaterThan(400);
    });
  });

  describe("retry", () => {
    it("retries on 500 with exponential backoff", async () => {
      let attempts = 0;

      server.use(
        http.get("https://api.example.com/v4_6_release/apis/3.0/test", () => {
          attempts++;
          if (attempts < 3) {
            return HttpResponse.json({ message: "Internal error" }, { status: 500 });
          }
          return HttpResponse.json({ ok: true });
        }),
      );

      const client = new CWClient(TEST_CONFIG, { retryBackoffMs: [50, 100, 200] });
      const result = await client.get("/test");

      expect(result.success).toBe(true);
      expect(attempts).toBe(3);
      expect(result.retried).toBe(true);
      expect(result.attempts).toBe(3);
    });

    it("does NOT retry 400 client errors", async () => {
      let attempts = 0;

      server.use(
        http.get("https://api.example.com/v4_6_release/apis/3.0/test", () => {
          attempts++;
          return HttpResponse.json({ message: "Bad request" }, { status: 400 });
        }),
      );

      const client = new CWClient(TEST_CONFIG, { retryBackoffMs: [50, 100, 200] });
      const result = await client.get("/test");

      expect(result.success).toBe(false);
      expect(attempts).toBe(1);
      expect(result.retried).toBe(false);
    });

    it("does NOT retry 404", async () => {
      let attempts = 0;

      server.use(
        http.get("https://api.example.com/v4_6_release/apis/3.0/test", () => {
          attempts++;
          return HttpResponse.json({ message: "Not found" }, { status: 404 });
        }),
      );

      const client = new CWClient(TEST_CONFIG, { retryBackoffMs: [50, 100, 200] });
      const result = await client.get("/test");

      expect(result.success).toBe(false);
      expect(attempts).toBe(1);
    });

    it("returns error after max retries exhausted", async () => {
      server.use(
        http.get("https://api.example.com/v4_6_release/apis/3.0/test", () => {
          return HttpResponse.json({ message: "Server error" }, { status: 500 });
        }),
      );

      const client = new CWClient(TEST_CONFIG, { retryBackoffMs: [50, 100, 200] });
      const result = await client.get("/test");

      expect(result.success).toBe(false);
      expect(result.retried).toBe(true);
      expect(result.attempts).toBe(4); // 1 initial + 3 retries
    });

    it("respects Retry-After header on 429", async () => {
      let attempts = 0;

      server.use(
        http.get("https://api.example.com/v4_6_release/apis/3.0/test", () => {
          attempts++;
          if (attempts === 1) {
            return HttpResponse.json(
              { message: "Rate limited" },
              { status: 429, headers: { "Retry-After": "1" } },
            );
          }
          return HttpResponse.json({ ok: true });
        }),
      );

      const client = new CWClient(TEST_CONFIG, { retryBackoffMs: [50, 100, 200] });
      const start = Date.now();
      const result = await client.get("/test");
      const elapsed = Date.now() - start;

      expect(result.success).toBe(true);
      expect(attempts).toBe(2);
      // Should have waited ~1 second (Retry-After: 1)
      expect(elapsed).toBeGreaterThan(900);
    });
  });

  describe("circuit breaker", () => {
    it("opens after threshold consecutive failures", async () => {
      server.use(
        http.get("https://api.example.com/v4_6_release/apis/3.0/test", () => {
          return HttpResponse.json({ message: "Down" }, { status: 500 });
        }),
      );

      const client = new CWClient(TEST_CONFIG, {
        retryBackoffMs: [10],
        maxRetries: 0, // no retries — makes counting easier
        circuitBreakerThreshold: 3,
        circuitBreakerTimeoutMs: 500,
      });

      // 3 failures should open the circuit
      for (let i = 0; i < 3; i++) {
        await client.get("/test");
      }

      // 4th request should be rejected immediately (circuit open)
      const result = await client.get("/test");
      expect(result.success).toBe(false);
      expect(result.circuitOpen).toBe(true);
      expect(result.error).toContain("unavailable");
    });

    it("transitions to half-open after timeout", async () => {
      let requestCount = 0;

      server.use(
        http.get("https://api.example.com/v4_6_release/apis/3.0/test", () => {
          requestCount++;
          return HttpResponse.json({ ok: true }); // success now
        }),
      );

      const client = new CWClient(TEST_CONFIG, {
        maxRetries: 0,
        circuitBreakerThreshold: 1,
        circuitBreakerTimeoutMs: 200,
      });

      // Trip the circuit with a real failure first
      server.use(
        http.get("https://api.example.com/v4_6_release/apis/3.0/test", () => {
          return HttpResponse.json({ message: "Down" }, { status: 500 });
        }),
      );
      await client.get("/test"); // failure -> opens circuit

      // Wait for timeout
      await new Promise((resolve) => setTimeout(resolve, 250));

      // Reset handler to success
      server.resetHandlers();
      server.use(
        http.get("https://api.example.com/v4_6_release/apis/3.0/test", () => {
          requestCount++;
          return HttpResponse.json({ ok: true });
        }),
      );

      // Should allow a probe request (half-open)
      const result = await client.get("/test");
      expect(result.success).toBe(true);
      expect(requestCount).toBe(1); // probe went through
    });

    it("resets to closed on successful probe", async () => {
      const client = new CWClient(TEST_CONFIG, {
        maxRetries: 0,
        circuitBreakerThreshold: 1,
        circuitBreakerTimeoutMs: 100,
      });

      // Trip the circuit
      server.use(
        http.get("https://api.example.com/v4_6_release/apis/3.0/test", () => {
          return HttpResponse.json({ message: "Down" }, { status: 500 });
        }),
      );
      await client.get("/test");

      // Wait for timeout, reset to success
      await new Promise((resolve) => setTimeout(resolve, 150));
      server.resetHandlers();
      server.use(
        http.get("https://api.example.com/v4_6_release/apis/3.0/test", () => {
          return HttpResponse.json({ ok: true });
        }),
      );

      // Probe succeeds -> circuit closes
      await client.get("/test");

      // Next request should also work (circuit closed, not half-open)
      const result = await client.get("/test");
      expect(result.success).toBe(true);
    });
  });

  describe("pagination", () => {
    it("getAll fetches multiple pages", async () => {
      let page = 0;

      server.use(
        http.get("https://api.example.com/v4_6_release/apis/3.0/company/companies", ({ request }) => {
          const url = new URL(request.url);
          page = parseInt(url.searchParams.get("page") ?? "1");
          const pageSize = parseInt(url.searchParams.get("pageSize") ?? "25");

          if (page === 1) {
            return HttpResponse.json(Array.from({ length: pageSize }, (_, i) => ({ id: i + 1 })));
          }
          if (page === 2) {
            return HttpResponse.json(Array.from({ length: 5 }, (_, i) => ({ id: pageSize + i + 1 })));
          }
          return HttpResponse.json([]);
        }),
      );

      const client = new CWClient(TEST_CONFIG);
      const result = await client.getAll("/company/companies", { pageSize: 10 });

      expect(result.success).toBe(true);
      expect(Array.isArray(result.data)).toBe(true);
      expect((result.data as unknown[]).length).toBe(15); // 10 + 5
    });

    it("getAll stops at MAX_PAGINATED_RESULTS", async () => {
      server.use(
        http.get("https://api.example.com/v4_6_release/apis/3.0/test", () => {
          // Always return full page to simulate large dataset
          return HttpResponse.json(Array.from({ length: 100 }, (_, i) => ({ id: i })));
        }),
      );

      const client = new CWClient(TEST_CONFIG, { maxPaginatedResults: 250 });
      const result = await client.getAll("/test", { pageSize: 100 });

      expect(result.success).toBe(true);
      // Should stop after fetching 250 (3 pages of 100, but bounded at 250)
      expect((result.data as unknown[]).length).toBeLessThanOrEqual(300);
    });
  });
});
