import { requireUser } from "@/server/auth/session";
import { createInventoryTemplate } from "@/server/inventory/importer";

export async function GET() {
  await requireUser();
  const buffer = await createInventoryTemplate();
  return new Response(new Uint8Array(buffer), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": "attachment; filename=akarino-inventory-template.xlsx", "Cache-Control": "private, no-store" } });
}
