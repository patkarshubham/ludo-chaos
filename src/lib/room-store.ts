import {
  DEFAULT_BOTS,
  getSeatsForCount,
  normalizeGameState,
  type EmojiEvent,
  type GameState,
  type Player,
} from "./game-engine.ts";

interface RoomRecord {
  state: GameState;
  listeners: Set<(state: GameState) => void>;
  lastActive: number;
  autoStartTimer?: ReturnType<typeof setTimeout>;
}

const WAITING_DURATION_MS = 30_000;

const globalForRooms = globalThis as unknown as {
  __ludoChaosRooms?: Map<string, RoomRecord>;
};

const rooms: Map<string, RoomRecord> =
  globalForRooms.__ludoChaosRooms ?? new Map<string, RoomRecord>();

if (!globalForRooms.__ludoChaosRooms) {
  globalForRooms.__ludoChaosRooms = rooms;
}

const ROOM_IDLE_TTL_MS = 30 * 60 * 1000; // 30 min idle
const FINISHED_ROOM_TTL_MS = 10 * 60 * 1000; // 10 min after game ends
const MAX_ACTIVE_ROOMS = 500; // Supports 500 concurrent rooms (~2,000 players)

function pruneExpiredRooms(): void {
  const now = Date.now();
  for (const [code, rec] of rooms.entries()) {
    const ttl = rec.state.status === "finished" ? FINISHED_ROOM_TTL_MS : ROOM_IDLE_TTL_MS;
    if (now - rec.lastActive > ttl && rec.listeners.size === 0) {
      if (rec.autoStartTimer) clearTimeout(rec.autoStartTimer);
      rooms.delete(code);
    }
  }
}

export function getServerStats(): {
  activeRooms: number;
  connectedClients: number;
  maxRooms: number;
} {
  pruneExpiredRooms();
  let connectedClients = 0;
  for (const rec of rooms.values()) {
    connectedClients += rec.listeners.size;
  }
  return {
    activeRooms: rooms.size,
    connectedClients,
    maxRooms: MAX_ACTIVE_ROOMS,
  };
}

function generateRoomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

function broadcast(record: RoomRecord): void {
  record.lastActive = Date.now();
  for (const listener of record.listeners) {
    try {
      listener(record.state);
    } catch {
      // Ignore closed stream listeners
    }
  }
}

export function getActiveRoomCount(): number {
  pruneExpiredRooms();
  return rooms.size;
}

export function getRoomState(rawCode: string): GameState | null {
  const code = rawCode.trim().toUpperCase();
  const record = rooms.get(code);
  return record ? record.state : null;
}

export function createLiveRoom(
  hostName: string,
  hostCity: string,
  uid: string
): { roomCode: string; state: GameState } {
  pruneExpiredRooms();
  if (rooms.size >= MAX_ACTIVE_ROOMS) {
    throw new Error("Server is at full room capacity. Please try again in a moment.");
  }
  const roomCode = generateRoomCode();
  const now = Date.now();
  const state: GameState = {
    status: "waiting",
    turnIndex: 0,
    lastDice: null,
    consecutiveSixes: 0,
    waitingForMove: false,
    winnerSeat: null,
    lastEvent: null,
    lastEmoji: null,
    waitingExpiresAt: now + WAITING_DURATION_MS,
    players: [
      {
        id: "p0",
        seat: 0,
        name: hostName.trim() || "Host",
        city: hostCity.trim() || "Bengaluru",
        isBot: false,
        uid,
        tokens: [-1, -1, -1, -1],
        sixes: 0,
        captures: 0,
      },
    ],
    updatedAt: now,
  };

  const record: RoomRecord = {
    state,
    listeners: new Set(),
    lastActive: now,
  };

  record.autoStartTimer = setTimeout(() => {
    const current = rooms.get(roomCode);
    if (current && current.state.status === "waiting") {
      startLiveRoom(roomCode, true);
    }
  }, WAITING_DURATION_MS);

  rooms.set(roomCode, record);

  return { roomCode, state };
}

export function joinLiveRoom(
  rawCode: string,
  playerName: string,
  playerCity: string,
  uid: string
): { roomCode: string; playerIndex: number; state: GameState } {
  const code = rawCode.trim().toUpperCase();
  const record = rooms.get(code);
  if (!record) {
    throw new Error("Room not found! Double-check the 6-character code.");
  }

  const existingIdx = record.state.players.findIndex((p) => p.uid === uid);
  if (existingIdx !== -1) {
    return { roomCode: code, playerIndex: existingIdx, state: record.state };
  }

  if (record.state.status !== "waiting") {
    throw new Error("This match has already started!");
  }

  if (record.state.players.length >= 4) {
    throw new Error("Room is full (4/4 players)!");
  }

  const nextIdx = record.state.players.length;
  const newPlayer: Player = {
    id: `p${nextIdx}`,
    seat: nextIdx,
    name: playerName.trim() || `Player ${nextIdx + 1}`,
    city: playerCity.trim() || "India",
    isBot: false,
    uid,
    tokens: [-1, -1, -1, -1],
    sixes: 0,
    captures: 0,
  };

  record.state = {
    ...record.state,
    players: [...record.state.players, newPlayer],
    updatedAt: Date.now(),
  };

  // If 4/4 players joined, start immediately
  if (record.state.players.length >= 4) {
    startLiveRoom(code, false);
  } else {
    broadcast(record);
  }

  return { roomCode: code, playerIndex: nextIdx, state: record.state };
}

export function startLiveRoom(rawCode: string, fillWithBots: boolean): GameState {
  const code = rawCode.trim().toUpperCase();
  const record = rooms.get(code);
  if (!record) throw new Error("Room not found.");

  if (record.autoStartTimer) {
    clearTimeout(record.autoStartTimer);
    record.autoStartTimer = undefined;
  }

  let players = [...record.state.players];
  const shouldFill = fillWithBots || players.length < 2;
  if (shouldFill && players.length < 4) {
    const needed = 4 - players.length;
    for (let i = 0; i < needed; i++) {
      const preset = DEFAULT_BOTS[i % DEFAULT_BOTS.length];
      players.push({
        id: `p${players.length}`,
        seat: players.length,
        name: preset.name,
        city: preset.city,
        isBot: true,
        uid: `bot-${players.length}`,
        tokens: [-1, -1, -1, -1],
        sixes: 0,
        captures: 0,
      });
    }
  }

  const seats = getSeatsForCount(players.length);
  players = players.map((p, idx) => ({
    ...p,
    id: `p${seats[idx]}`,
    seat: seats[idx],
  }));

  record.state = {
    ...record.state,
    status: "playing",
    waitingExpiresAt: null,
    players,
    updatedAt: Date.now(),
  };
  broadcast(record);
  return record.state;
}

export function syncLiveRoom(rawCode: string, incoming: unknown): GameState {
  const code = rawCode.trim().toUpperCase();
  const record = rooms.get(code);
  if (!record) throw new Error("Room not found.");

  const normalized = normalizeGameState(incoming);
  if (!normalized) throw new Error("Invalid game state.");

  record.state = {
    ...normalized,
    updatedAt: Date.now(),
  };
  broadcast(record);
  return record.state;
}

export function emitLiveEmoji(rawCode: string, emojiEvent: EmojiEvent): GameState {
  const code = rawCode.trim().toUpperCase();
  const record = rooms.get(code);
  if (!record) throw new Error("Room not found.");

  record.state = {
    ...record.state,
    lastEmoji: emojiEvent,
    updatedAt: Date.now(),
  };
  broadcast(record);
  return record.state;
}

export function subscribeLiveRoom(
  rawCode: string,
  listener: (state: GameState) => void
): () => void {
  const code = rawCode.trim().toUpperCase();
  const record = rooms.get(code);
  if (!record) return () => {};
  record.listeners.add(listener);
  return () => {
    record.listeners.delete(listener);
  };
}
