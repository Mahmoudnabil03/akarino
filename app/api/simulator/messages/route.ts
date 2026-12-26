import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { simulateIncomingAction } from "@/server/actions/conversations";
import { simulatorInputSchema } from "@/lib/validation/schemas";

export async function POST(request: NextRequest) {
  // The simulator only exists in development/demo mode; report 404 in production so the
  // endpoint is not even advertised (simulateIncomingAction enforces the same guard).
  if (!env.isDemo) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    const input = simulatorInputSchema.parse(await request.json());
    const result = await simulateIncomingAction(input);
    return NextResponse.json(result, { status: result.ok ? 201 : 400 });
  } catch { return NextResponse.json({ ok: false, message: "Invalid simulator payload" }, { status: 400 }); }
}