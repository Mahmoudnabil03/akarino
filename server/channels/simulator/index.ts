import type { ChannelAdapter, OutboundRequest, OutboundResult } from "../types";

export const simulatorAdapter: ChannelAdapter = {
  provider: "simulator",
  async send(request: OutboundRequest): Promise<OutboundResult> {
    if (!request.text.trim()) return { state: "failed", error: "لا يمكن إرسال رسالة فارغة.", retryable: false };
    return { state: "sent", externalId: `sim-${request.idempotencyKey}`, providerResponse: "SIMULATED_DELIVERY" };
  },
};
