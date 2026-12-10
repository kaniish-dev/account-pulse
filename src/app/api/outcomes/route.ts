import { NextResponse } from "next/server";
import { getOutcomes, addOutcome } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const outcomes = await getOutcomes();
  return NextResponse.json({ outcomes });
}

export async function POST(req: Request) {
  const body = await req.json();
  const { clientId, clientName, action, result, note } = body ?? {};
  if (!clientId || !action || !result) {
    return NextResponse.json({ error: "clientId, action and result are required" }, { status: 400 });
  }
  const outcome = await addOutcome({
    clientId,
    clientName: clientName ?? clientId,
    action,
    result,
    note: note ?? "",
  });
  return NextResponse.json({ outcome });
}
