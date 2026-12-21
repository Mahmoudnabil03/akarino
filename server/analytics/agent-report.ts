import type { AppState } from "@/server/db/types";

export type AgentReportRow = {
  agentId: string;
  agentName: string;
  assignedLeads: number;
  medianFirstResponseMinutes: number;
  viewings: number;
  wonDeals: number;
};

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

export function buildAgentReport(state: AppState): AgentReportRow[] {
  return state.users.filter((user) => user.active && user.role === "agent").map((agent) => {
    const assignedLeads = state.leads.filter((lead) => lead.assigneeId === agent.id);
    const responseTimes: number[] = [];
    for (const lead of assignedLeads) {
      const conversation = state.conversations.find((item) => item.id === lead.conversationId);
      if (!conversation) continue;
      const messages = state.messages.filter((item) => item.conversationId === conversation.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      const incoming = messages.find((item) => item.direction === "incoming");
      if (!incoming) continue;
      const outgoing = messages.find((item) =>
        item.direction === "outgoing" &&
        item.kind === "text" &&
        item.createdAt >= (lead.assignedAt || incoming.createdAt),
      );
      if (outgoing) responseTimes.push(Math.max(0, Math.round((new Date(outgoing.createdAt).getTime() - new Date(incoming.createdAt).getTime()) / 60_000)));
    }
    return {
      agentId: agent.id,
      agentName: agent.name,
      assignedLeads: assignedLeads.length,
      medianFirstResponseMinutes: median(responseTimes),
      viewings: state.appointments.filter((item) => item.agentId === agent.id && item.status !== "cancelled").length,
      wonDeals: assignedLeads.filter((lead) => lead.qualification === "won").length,
    };
  });
}
