import { getPrisma } from "../../../lib/prisma";

// Never cache a health check.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await getPrisma().$queryRaw`SELECT 1`;
    return Response.json({ status: "ok" });
  } catch {
    // Deliberately generic: no error details or connection strings in the
    // response or the log.
    console.error("Health check failed: database not reachable");
    return Response.json({ status: "error" }, { status: 503 });
  }
}