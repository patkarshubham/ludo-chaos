import { NextResponse } from "next/server";
import { createLiveRoom, getServerStats } from "@/lib/room-store";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    live: true,
    ...getServerStats(),
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      hostName?: string;
      hostCity?: string;
      uid?: string;
    };
    const uid = body.uid?.trim() || `p-${Math.random().toString(36).slice(2, 10)}`;
    const result = createLiveRoom(body.hostName || "Host", body.hostCity || "Bengaluru", uid);
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create room." },
      { status: 400 }
    );
  }
}
