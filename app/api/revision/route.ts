import { requireUser } from "@/server/auth/session";
import { getStoreRevision } from "@/server/db/repository";

export async function GET() {
  await requireUser();
  const revision = await getStoreRevision();
  return new Response(JSON.stringify({ revision }), { headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store" } });
}
