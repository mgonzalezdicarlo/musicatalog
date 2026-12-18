// @vitest-environment node
import { config } from "dotenv";
import { afterEach, describe, expect, it, vi } from "vitest";

// Vitest does not load .env.local on its own (Next.js does). In CI,
// DATABASE_URL comes from the environment and this is a no-op.
config({ path: ".env.local", quiet: true });

async function callHealth() {
  // Fresh module registry so the route builds a client from the current env.
  vi.resetModules();
  const { GET } = await import("./route");
  const { getPrisma } = await import("../../../lib/prisma");
  try {
    const response = await GET();
    return { status: response.status, body: await response.json() };
  } finally {
    try {
      await getPrisma().$disconnect();
    } catch {
      // Client was never created (e.g. DATABASE_URL missing); nothing to close.
    }
  }
}

describe("GET /api/health", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("returns 200 and status ok when the database is reachable", async () => {
    expect(
      process.env.DATABASE_URL,
      "DATABASE_URL must point to a running local PostgreSQL (see .env.example)",
    ).toBeTruthy();

    const { status, body } = await callHealth();

    expect(status).toBe(200);
    expect(body).toEqual({ status: "ok" });
  });

  it("returns 503 and status error when the database is unreachable", async () => {
    // Port 1 on localhost: nothing listens there, so the connection is refused.
    vi.stubEnv("DATABASE_URL", "postgresql://nobody:nobody@127.0.0.1:1/nodb");
    vi.spyOn(console, "error").mockImplementation(() => {});

    const { status, body } = await callHealth();

    expect(status).toBe(503);
    expect(body).toEqual({ status: "error" });
  });
});