import type { CWConfig, CWResponse } from "../types.js";
import {
  RATE_LIMIT_PER_MINUTE,
  RETRYABLE_STATUS_CODES,
  RETRY_BACKOFF_MS,
  MAX_RETRIES,
  CIRCUIT_BREAKER_THRESHOLD,
  CIRCUIT_BREAKER_TIMEOUT_MS,
  MAX_PAGINATED_RESULTS,
  DEFAULT_PAGE_SIZE,
} from "../constants.js";

interface CWClientOptions {
  rateLimitPerMinute?: number;
  /** Override initial token count for testing (defaults to capacity) */
  rateLimitInitialTokens?: number;
  retryBackoffMs?: number[];
  maxRetries?: number;
  circuitBreakerThreshold?: number;
  circuitBreakerTimeoutMs?: number;
  maxPaginatedResults?: number;
}

class TokenBucket {
  private tokens: number;
  private readonly capacity: number;
  private readonly refillRate: number; // tokens per ms
  private lastRefill: number;

  constructor(tokensPerMinute: number, initialTokens?: number) {
    this.capacity = tokensPerMinute;
    this.tokens = initialTokens ?? tokensPerMinute;
    this.refillRate = tokensPerMinute / 60_000;
    this.lastRefill = Date.now();
  }

  private refill(): void {
    const now = Date.now();
    const elapsed = now - this.lastRefill;
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillRate);
    this.lastRefill = now;
  }

  async acquire(): Promise<void> {
    this.refill();
    if (this.tokens >= 1) {
      this.tokens -= 1;
      return;
    }
    // Wait for a token
    const waitMs = (1 - this.tokens) / this.refillRate;
    return new Promise((resolve) => {
      setTimeout(() => {
        this.refill();
        this.tokens -= 1;
        resolve();
      }, Math.ceil(waitMs));
    });
  }
}

type CircuitState = "closed" | "open" | "half-open";

class CircuitBreaker {
  private state: CircuitState = "closed";
  private failures = 0;
  private lastFailureTime = 0;
  private readonly threshold: number;
  private readonly timeoutMs: number;

  constructor(threshold: number, timeoutMs: number) {
    this.threshold = threshold;
    this.timeoutMs = timeoutMs;
  }

  canRequest(): boolean {
    if (this.state === "closed") return true;
    if (this.state === "open") {
      if (Date.now() - this.lastFailureTime >= this.timeoutMs) {
        this.state = "half-open";
        return true;
      }
      return false;
    }
    // half-open: allow one probe
    return true;
  }

  recordSuccess(): void {
    this.failures = 0;
    this.state = "closed";
  }

  recordFailure(): void {
    this.failures++;
    this.lastFailureTime = Date.now();
    if (this.failures >= this.threshold) {
      this.state = "open";
    }
  }
}

export class CWClient {
  private authHeader: string;
  private clientId: string;
  private baseUrl: string;
  private rateLimiter: TokenBucket;
  private retryBackoffMs: number[];
  private maxRetries: number;
  private circuitBreaker: CircuitBreaker;
  private maxPaginatedResults: number;

  constructor(config: CWConfig, options?: CWClientOptions) {
    const raw = `${config.companyId}+${config.publicKey}:${config.privateKey}`;
    this.authHeader = "Basic " + Buffer.from(raw).toString("base64");
    this.clientId = config.clientId;
    this.baseUrl = config.siteUrl.replace(/\/+$/, "");
    this.rateLimiter = new TokenBucket(
      options?.rateLimitPerMinute ?? RATE_LIMIT_PER_MINUTE,
      options?.rateLimitInitialTokens,
    );
    this.retryBackoffMs = options?.retryBackoffMs ?? RETRY_BACKOFF_MS;
    this.maxRetries = options?.maxRetries ?? MAX_RETRIES;
    this.circuitBreaker = new CircuitBreaker(
      options?.circuitBreakerThreshold ?? CIRCUIT_BREAKER_THRESHOLD,
      options?.circuitBreakerTimeoutMs ?? CIRCUIT_BREAKER_TIMEOUT_MS,
    );
    this.maxPaginatedResults = options?.maxPaginatedResults ?? MAX_PAGINATED_RESULTS;
  }

  private buildUrl(endpoint: string, params?: Record<string, unknown>): string {
    const url = new URL(`${this.baseUrl}${endpoint}`);
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== null) {
          url.searchParams.set(key, String(value));
        }
      }
    }
    return url.toString();
  }

  private headers(): Record<string, string> {
    return {
      Authorization: this.authHeader,
      clientId: this.clientId,
      "Content-Type": "application/json",
    };
  }

  private async request(method: string, endpoint: string, options?: {
    params?: Record<string, unknown>;
    body?: unknown;
  }): Promise<CWResponse> {
    if (!this.circuitBreaker.canRequest()) {
      return {
        success: false,
        error: "CW API unavailable (circuit open)",
        circuitOpen: true,
        retried: false,
      };
    }

    const url = this.buildUrl(endpoint, options?.params);
    let lastError: CWResponse | undefined;

    for (let attempt = 1; attempt <= 1 + this.maxRetries; attempt++) {
      await this.rateLimiter.acquire();

      try {
        const resp = await fetch(url, {
          method,
          headers: this.headers(),
          body: options?.body ? JSON.stringify(options.body) : undefined,
        });

        if (resp.status === 204) {
          this.circuitBreaker.recordSuccess();
          return { success: true, retried: attempt > 1, attempts: attempt };
        }

        let data: unknown;
        try {
          data = await resp.json();
        } catch {
          data = undefined;
        }

        if (resp.ok) {
          this.circuitBreaker.recordSuccess();
          return { success: true, data, retried: attempt > 1, attempts: attempt };
        }

        const errorMsg = typeof data === "object" && data && "message" in data
          ? (data as { message: string }).message
          : `HTTP ${resp.status}`;

        lastError = {
          success: false,
          error: `CW API ${resp.status}: ${errorMsg}`,
          status: resp.status,
          retried: attempt > 1,
          attempts: attempt,
        };

        // Don't retry client errors
        if (!RETRYABLE_STATUS_CODES.has(resp.status)) {
          return lastError;
        }

        // Retry: determine wait time
        if (attempt <= this.maxRetries) {
          let waitMs = this.retryBackoffMs[attempt - 1] ?? this.retryBackoffMs[this.retryBackoffMs.length - 1];

          // Respect Retry-After header on 429
          if (resp.status === 429) {
            const retryAfter = resp.headers.get("Retry-After");
            if (retryAfter) {
              const seconds = parseInt(retryAfter, 10);
              if (!isNaN(seconds)) {
                waitMs = seconds * 1000;
              }
            }
          }

          await new Promise((resolve) => setTimeout(resolve, waitMs));
        }
      } catch (err) {
        lastError = {
          success: false,
          error: `Network error: ${err instanceof Error ? err.message : String(err)}`,
          retried: attempt > 1,
          attempts: attempt,
        };

        // Retry network errors
        if (attempt <= this.maxRetries) {
          const waitMs = this.retryBackoffMs[attempt - 1] ?? this.retryBackoffMs[this.retryBackoffMs.length - 1];
          await new Promise((resolve) => setTimeout(resolve, waitMs));
        }
      }
    }

    // All retries exhausted — record failure for circuit breaker
    this.circuitBreaker.recordFailure();

    return lastError ?? { success: false, error: "Unknown error", retried: true };
  }

  async get(endpoint: string, params?: Record<string, unknown>): Promise<CWResponse> {
    return this.request("GET", endpoint, { params });
  }

  async post(endpoint: string, body: unknown): Promise<CWResponse> {
    return this.request("POST", endpoint, { body });
  }

  async patch(endpoint: string, body: unknown): Promise<CWResponse> {
    return this.request("PATCH", endpoint, { body });
  }

  async put(endpoint: string, body: unknown): Promise<CWResponse> {
    return this.request("PUT", endpoint, { body });
  }

  async delete(endpoint: string): Promise<CWResponse> {
    return this.request("DELETE", endpoint);
  }

  async getAll(endpoint: string, params?: Record<string, unknown>): Promise<CWResponse> {
    const pageSize = (params?.pageSize as number) ?? DEFAULT_PAGE_SIZE;
    const allItems: unknown[] = [];
    let page = 1;

    while (allItems.length < this.maxPaginatedResults) {
      const result = await this.get(endpoint, { ...params, pageSize, page });

      if (!result.success) {
        return result;
      }

      const items = result.data as unknown[];
      if (!Array.isArray(items)) {
        return { success: true, data: allItems };
      }

      allItems.push(...items);

      if (items.length < pageSize) {
        break; // Last page
      }

      page++;
    }

    return { success: true, data: allItems.slice(0, this.maxPaginatedResults) };
  }
}
