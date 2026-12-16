import { NextRequest, NextResponse } from "next/server";
import { simulateIncomingAction } from "@/server/actions/conversations";
import { simulatorInputSchema } from "@/lib/validation/schemas";

export async function POST(request: NextRequest) {
  try {
    const input = simulatorInputSchema.parse(await request.json());
    const result = await simulateIncomingAction(input);
    return NextResponse.json(result, { status: result.ok ? 201 : 400 });
  } catch { return NextResponse.json({ ok: false, message: "Invalid simulator payload" }, { status: 400 }); }
}
