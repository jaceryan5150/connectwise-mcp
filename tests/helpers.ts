import type { CWConfig, CWResponse } from "../src/types.js";

export const TEST_CONFIG: CWConfig = {
  companyId: "TestCo",
  publicKey: "pubkey123",
  privateKey: "privkey456",
  clientId: "client-uuid",
  siteUrl: "https://api.example.com/v4_6_release/apis/3.0",
};

/** Create a mock CWClient for tool-level tests */
export function createMockClient(overrides: Partial<Record<string, (...args: unknown[]) => Promise<CWResponse>>> = {}) {
  return {
    get: async () => ({ success: true, data: [] }) as CWResponse,
    post: async () => ({ success: true, data: {} }) as CWResponse,
    patch: async () => ({ success: true, data: {} }) as CWResponse,
    put: async () => ({ success: true, data: {} }) as CWResponse,
    delete: async () => ({ success: true }) as CWResponse,
    getAll: async () => ({ success: true, data: [] }) as CWResponse,
    ...overrides,
  };
}
