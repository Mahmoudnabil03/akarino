import { requireUser } from "@/server/auth/session";
import { getAppStateForUser } from "@/server/db/repository";

function csvCell(value: unknown): string { let text = String(value ?? ""); if (/^[=+\-@]/.test(text)) text = `'${text}`; return `"${text.replace(/"/g, '""')}"`; }

export async function GET(request: Request) {
  const user = await requireUser();
  // Export reflects the caller's role scope: agents get their assigned records only.
  const state = await getAppStateForUser(user); const days = Math.min(90, Math.max(1, Number(new URL(request.url).searchParams.get("days")) || 30)); const since = new Date(Date.now() - days * 86400000);
  const rows: unknown[][] = [["القناة", "العملاء", "المؤهلون", "المعاينات", "المعاينات التي تمت"]];
  ["simulator", "messenger", "instagram", "youtube", "tiktok"].forEach((provider) => {
    const leads = state.leads.filter((lead) => lead.source === provider && new Date(lead.updatedAt) >= since); const conversationIds = state.conversations.filter((item) => item.provider === provider).map((item) => item.id);
    const appointments = state.appointments.filter((item) => item.conversationId && conversationIds.includes(item.conversationId) && new Date(item.createdAt) >= since);
    rows.push([provider, leads.length, leads.filter((lead) => ["qualified", "viewing", "won"].includes(lead.qualification)).length, appointments.length, appointments.filter((item) => item.status === "completed").length]);
  });
  const csv = "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename=akarino-analytics-${days}d.csv`, "Cache-Control": "private, no-store" } });
}
