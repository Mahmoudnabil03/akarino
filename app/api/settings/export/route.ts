import { requireUser } from "@/server/auth/session";
import { getAppState } from "@/server/db/repository";

export async function GET() {
  const user = await requireUser(["admin"]);
  const state = await getAppState(user);
  return new Response(JSON.stringify({ exportedAt: new Date().toISOString(), data: state }, null, 2), { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename=akarino-export-${new Date().toISOString().slice(0, 10)}.json`, "Cache-Control": "private, no-store" } });
}
