import test from "node:test";
import assert from "node:assert/strict";
import {
  createLiveRoom,
  getServerStats,
  joinLiveRoom,
  startLiveRoom,
  subscribeLiveRoom,
  syncLiveRoom,
} from "./room-store.ts";

test("handles 100 concurrent rooms and 400 concurrent players cleanly", () => {
  const ROOM_COUNT = 100;
  const unsubs: Array<() => void> = [];
  const roomCodes: string[] = [];
  let broadcastCount = 0;

  // Create 100 rooms and join 3 additional players into each (400 players total)
  for (let i = 0; i < ROOM_COUNT; i++) {
    const { roomCode } = createLiveRoom(`Host-${i}`, "Bengaluru", `host-${i}`);
    roomCodes.push(roomCode);

    // Subscribe all 4 players' SSE listeners
    unsubs.push(subscribeLiveRoom(roomCode, () => { broadcastCount++; }));
    for (let p = 1; p < 4; p++) {
      const joined = joinLiveRoom(roomCode, `Player-${i}-${p}`, "Mumbai", `p-${i}-${p}`);
      assert.equal(joined.playerIndex, p);
      unsubs.push(subscribeLiveRoom(roomCode, () => { broadcastCount++; }));
    }
  }

  const stats = getServerStats();
  assert.ok(stats.activeRooms >= ROOM_COUNT);
  assert.ok(stats.connectedClients >= ROOM_COUNT * 4);

  // Sync a move in every room and verify all 400 listeners receive updates
  const beforeSync = broadcastCount;
  for (const code of roomCodes) {
    const state = startLiveRoom(code, false);
    state.lastDice = 6;
    syncLiveRoom(code, state);
  }
  assert.ok(broadcastCount - beforeSync >= ROOM_COUNT * 4);

  // Cleanup all listeners
  unsubs.forEach((fn) => fn());
});
