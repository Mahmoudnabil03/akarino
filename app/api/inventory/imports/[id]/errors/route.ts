import { requireUser } from "@/server/auth/session";
import { readStore } from "@/server/db/repository";
import { createImportErrorReport } from "@/server/inventory/importer";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireUser(["admin", "manager"]);
  const { id } = await params; const store = await readStore(); const record = store.imports.find((item) => item.id === id);
  if (!record) return Response.json({ error: "Import not found" }, { status: 404 });
  const buffer = await createImportErrorReport(record.rows);
  return new Response(new Uint8Array(buffer), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename=akarino-import-${record.id}-report.xlsx`, "Cache-Control": "private, no-store" } });
}
