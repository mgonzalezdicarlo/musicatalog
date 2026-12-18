import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
let client: PrismaClient | undefined;

function createClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set");
  }
  const adapter = new PrismaPg({
    connectionString,
    // Fail fast instead of hanging when the database is unreachable.
    connectionTimeoutMillis: 5000,
  });
  return new PrismaClient({ adapter });
}

/**
 * Lazily creates the Prisma client, so importing this module never needs
 * DATABASE_URL (e.g. during `next build`). In development the client is kept
 * on globalThis so hot reloads don't open a new connection pool each time.
 */
export function getPrisma(): PrismaClient {
  if (process.env.NODE_ENV === "development") {
    return (globalForPrisma.prisma ??= createClient());
  }
  return (client ??= createClient());
}