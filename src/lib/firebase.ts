"use client";

import {
  normalizeGameState,
  type EmojiEvent,
  type GameState,
} from "./game-engine";

let cachedUid: string | null = null;

export function getFallbackUid(): string {
  if (cachedUid) return cachedUid;
  if (typeof window !== "undefined") {
    const stored = window.sessionStorage.getItem("ludo_chaos_uid");
    if (stored) {
      cachedUid = stored;
      return stored;
    }
    const fresh = "u-" + Math.random().toString(36).slice(2, 10);
    window.sessionStorage.setItem("ludo_chaos_uid", fresh);
    cachedUid = fresh;
    return fresh;
  }
  return "u-ssr";
}

export function subscribeConnection(onChange: (connected: boolean) => void): () => void {
  if (typeof window === "undefined") return () => {};
  let active = true;

  const check = () => {
    fetch("/api/rooms", { cache: "no-store" })
      .then((res) => {
        if (active) onChange(res.ok);
      })
      .catch(() => {
        if (active) onChange(false);
      });
  };

  check();
  const interval = window.setInterval(check, 25000);
  window.addEventListener("online", check);
  const onOffline = () => {
    if (active) onChange(false);
  };
  window.addEventListener("offline", onOffline);

  return () => {
    active = false;
    window.clearInterval(interval);
    window.removeEventListener("online", check);
    window.removeEventListener("offline", onOffline);
  };
}

export async function createOnlineRoom(
  hostName: string,
  hostCity: string
): Promise<{ roomCode: string; uid: string; state: GameState }> {
  const uid = getFallbackUid();
  const res = await fetch("/api/rooms", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hostName, hostCity, uid }),
  });

  const data = (await res.json()) as { roomCode?: string; state?: unknown; error?: string };
  if (!res.ok || !data.roomCode) {
    throw new Error(data.error || "Could not create live room.");
  }

  const normalized = normalizeGameState(data.state);
  if (!normalized) throw new Error("Invalid room response.");
  return { roomCode: data.roomCode, uid, state: normalized };
}

export async function joinOnlineRoom(
  rawCode: string,
  playerName: string,
  playerCity: string
): Promise<{ roomCode: string; uid: string; playerIndex: number; state: GameState }> {
  const code = rawCode.trim().toUpperCase();
  if (!code) throw new Error("Please enter a valid 6-character room code!");

  const uid = getFallbackUid();
  const res = await fetch(`/api/rooms/${encodeURIComponent(code)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "join", playerName, playerCity, uid }),
  });

  const data = (await res.json()) as {
    roomCode?: string;
    playerIndex?: number;
    state?: unknown;
    error?: string;
  };
  if (!res.ok || !data.roomCode || typeof data.playerIndex !== "number") {
    throw new Error(data.error || "Could not join room.");
  }

  const normalized = normalizeGameState(data.state);
  if (!normalized) throw new Error("Invalid room response.");
  return {
    roomCode: data.roomCode,
    uid,
    playerIndex: data.playerIndex,
    state: normalized,
  };
}

export async function startOnlineMatch(
  roomCode: string,
  _state: GameState,
  fillWithBots: boolean
): Promise<void> {
  const res = await fetch(`/api/rooms/${encodeURIComponent(roomCode)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "start", fillWithBots }),
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || "Failed to start online match.");
  }
}

export async function syncRoomState(roomCode: string, state: GameState): Promise<void> {
  await fetch(`/api/rooms/${encodeURIComponent(roomCode)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "sync", state }),
  });
}

export async function sendOnlineEmoji(roomCode: string, emojiEvent: EmojiEvent): Promise<void> {
  await fetch(`/api/rooms/${encodeURIComponent(roomCode)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "emoji", emojiEvent }),
  });
}

export function subscribeRoom(
  roomCode: string,
  onState: (state: GameState) => void,
  onError?: (err: Error) => void
): () => void {
  if (typeof window === "undefined") return () => {};

  let closed = false;
  let source: EventSource | null = null;
  let reconnectTimer: number | null = null;
  let attempts = 0;

  const connect = () => {
    if (closed) return;
    source = new EventSource(`/api/rooms/${encodeURIComponent(roomCode)}/stream`);

    source.onopen = () => {
      attempts = 0;
    };

    source.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data) as unknown;
        const normalized = normalizeGameState(parsed);
        if (normalized) onState(normalized);
      } catch {
        // Ignore malformed chunk
      }
    };

    source.onerror = () => {
      source?.close();
      source = null;
      if (closed) return;
      attempts += 1;
      if (attempts > 6) {
        onError?.(new Error("Live room connection lost. Please rejoin."));
        return;
      }
      const backoffMs = Math.min(8000, 600 * attempts);
      reconnectTimer = window.setTimeout(connect, backoffMs);
    };
  };

  connect();

  return () => {
    closed = true;
    if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
    source?.close();
  };
}
