import { createFileRoute } from "@tanstack/react-router";
import { getSql } from "@/lib/db";

async function cleanup(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const sql = await getSql();
  const deleted = await sql.query<{ code: string }>(
    "DELETE FROM rooms WHERE expires_at <= now() RETURNING code",
    [],
  );
  return Response.json({ ok: true, deletedRooms: deleted.length });
}

export const Route = createFileRoute("/api/cleanup")({
  server: { handlers: { GET: ({ request }) => cleanup(request) } },
});
