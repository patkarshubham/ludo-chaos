import { NextResponse } from "next/server";
import {
  emitLiveEmoji,
  getRoomState,
  joinLiveRoom,
  startLiveRoom,
  syncLiveRoom,
} from "@/lib/room-store";
import type { EmojiEvent } from "@/lib/game-engine";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const state = getRoomState(code);
  if (!state) {
    return NextResponse.json({ error: "Room not found." }, { status: 404 });
  }
  return NextResponse.json({ roomCode: code.toUpperCase(), state });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  try {
    const body = (await req.json()) as {
      action: "join" | "start" | "sync" | "emoji";
      playerName?: string;
      playerCity?: string;
      uid?: string;
      fillWithBots?: boolean;
      state?: unknown;
      emojiEvent?: EmojiEvent;
    };

    if (body.action === "join") {
      const uid = body.uid?.trim() || `p-${Math.random().toString(36).slice(2, 10)}`;
      const res = joinLiveRoom(code, body.playerName || "Player", body.playerCity || "India", uid);
      return NextResponse.json(res);
    }

    if (body.action === "start") {
      const state = startLiveRoom(code, Boolean(body.fillWithBots));
      return NextResponse.json({ roomCode: code.toUpperCase(), state });
    }

    if (body.action === "sync") {
      const state = syncLiveRoom(code, body.state);
      return NextResponse.json({ roomCode: code.toUpperCase(), state });
    }

    if (body.action === "emoji" && body.emojiEvent) {
      const state = emitLiveEmoji(code, body.emojiEvent);
      return NextResponse.json({ roomCode: code.toUpperCase(), state });
    }

    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Room action failed." },
      { status: 400 }
    );
  }
}
