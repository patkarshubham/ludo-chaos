export const MAIN_PATH: readonly [number, number][] = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6], [0, 7], [0, 8],
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14], [7, 14], [8, 14],
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8], [14, 7], [14, 6],
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0], [7, 0], [6, 0],
];

export const START_INDEX: readonly [number, number, number, number] = [0, 13, 26, 39];
export const SAFE_GLOBAL = new Set<number>([0, 8, 13, 21, 26, 34, 39, 47]);
export const HOME_STEP = 56;

export const HOME_COLS: readonly (readonly [number, number][])[] = [
  [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
  [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
];

export const YARD_SLOTS: readonly (readonly [number, number][])[] = [
  [[2, 2], [2, 3], [3, 2], [3, 3]],
  [[2, 11], [2, 12], [3, 11], [3, 12]],
  [[11, 11], [11, 12], [12, 11], [12, 12]],
  [[11, 2], [11, 3], [12, 2], [12, 3]],
];

export const SEAT_COLORS = ["#e06d62", "#5b9a8b", "#d9a441", "#5b84b1"] as const;
export const SEAT_LABELS = ["Coral", "Jade", "Gold", "Cobalt"] as const;

export const DEFAULT_BOTS = [
  { name: "Rohan", city: "Mumbai" },
  { name: "Priya", city: "Delhi" },
  { name: "Aman", city: "Lucknow" },
] as const;

export interface Player {
  id: string;
  seat: number; // 0..3 board corner
  name: string;
  city: string;
  isBot: boolean;
  uid: string;
  tokens: [number, number, number, number];
  sixes: number;
  captures: number;
  missedTurns?: number;
}

export type GameEventType =
  | "roll"
  | "open"
  | "hop"
  | "capture"
  | "home"
  | "doubleSix"
  | "tripleSix"
  | "noMove"
  | "win";

export interface GameEvent {
  type: GameEventType;
  text: string;
  playerSeat: number;
  ts: number;
}

export interface EmojiEvent {
  emoji: string;
  count: number;
  sender: string;
  ts: number;
}

export interface GameState {
  status: "waiting" | "playing" | "finished";
  turnIndex: number;
  lastDice: number | null;
  consecutiveSixes: number;
  waitingForMove: boolean;
  winnerSeat: number | null;
  lastEvent: GameEvent | null;
  lastEmoji: EmojiEvent | null;
  waitingExpiresAt?: number | null;
  players: Player[];
  updatedAt?: number;
}

export interface MoveOutcome {
  opened: boolean;
  captured: boolean;
  reachedHome: boolean;
  won: boolean;
  bonusTurn: boolean;
}

export function getSeatsForCount(count: number, preferredSeat = 0): number[] {
  const start = ((preferredSeat % 4) + 4) % 4;
  if (count === 2) return [start, (start + 2) % 4];
  if (count === 3) return [start, (start + 1) % 4, (start + 2) % 4];
  return [start, (start + 1) % 4, (start + 2) % 4, (start + 3) % 4];
}

export function getRankedStandings(players: Player[]): Array<{
  player: Player;
  rank: number;
  homeCount: number;
  progressScore: number;
}> {
  const scored = players.map((player) => {
    const homeCount = player.tokens.filter((t) => t >= HOME_STEP).length;
    const progressScore = player.tokens.reduce(
      (sum, step) => sum + (step < 0 ? 0 : step + 1),
      0
    );
    return { player, homeCount, progressScore };
  });

  scored.sort((a, b) => {
    if (b.homeCount !== a.homeCount) return b.homeCount - a.homeCount;
    if (b.progressScore !== a.progressScore) return b.progressScore - a.progressScore;
    return b.player.captures - a.player.captures;
  });

  return scored.map((item, idx) => ({
    ...item,
    rank: idx + 1,
  }));
}

export function getTokenCoord(seat: number, step: number, tokenIdx: number): [number, number] {
  if (step === -1) return YARD_SLOTS[seat][tokenIdx];
  if (step >= 51 && step <= 55) return HOME_COLS[seat][step - 51];
  if (step >= HOME_STEP) return [7, 7];
  return MAIN_PATH[(START_INDEX[seat] + step) % 52];
}

export function getGlobalIndex(seat: number, step: number): number | null {
  if (step < 0 || step > 50) return null;
  return (START_INDEX[seat] + step) % 52;
}

export function getLegalTokens(player: Player, roll: number): number[] {
  const legal: number[] = [];
  for (let idx = 0; idx < 4; idx++) {
    const step = player.tokens[idx];
    if (step >= HOME_STEP) continue;
    if (step === -1) {
      if (roll === 6) legal.push(idx);
    } else if (step + roll <= HOME_STEP) {
      legal.push(idx);
    }
  }
  return legal;
}

function isTileInDanger(state: GameState, playerIdx: number, globalIdx: number): boolean {
  if (SAFE_GLOBAL.has(globalIdx)) return false;
  for (let oIdx = 0; oIdx < state.players.length; oIdx++) {
    if (oIdx === playerIdx) continue;
    const opp = state.players[oIdx];
    for (const oStep of opp.tokens) {
      const oppGlobal = getGlobalIndex(opp.seat, oStep);
      if (oppGlobal === null) continue;
      const dist = (globalIdx - oppGlobal + 52) % 52;
      if (dist >= 1 && dist <= 6 && oStep + dist <= 50) {
        return true;
      }
    }
  }
  return false;
}

export function chooseSmartBotToken(state: GameState, playerIdx: number, roll: number): number {
  const player = state.players[playerIdx];
  const legal = getLegalTokens(player, roll);
  if (legal.length === 0) return -1;
  if (legal.length === 1) return legal[0];

  let bestToken = legal[0];
  let bestScore = -Infinity;

  for (const tIdx of legal) {
    const currentStep = player.tokens[tIdx];
    const nextStep = currentStep === -1 ? 0 : currentStep + roll;
    let score = 0;

    // Finishing a token grants a bonus turn and brings victory closer
    if (nextStep === HOME_STEP) {
      score += 120;
    }

    // Opening a token out of the yard on a 6
    if (currentStep === -1) {
      score += 65;
    }

    // Entering the safe home column
    if (currentStep <= 50 && nextStep >= 51 && nextStep < HOME_STEP) {
      score += 55;
    }

    const currGlobal = getGlobalIndex(player.seat, currentStep);
    const nextGlobal = getGlobalIndex(player.seat, nextStep);

    // Capturing an opponent token
    if (nextGlobal !== null && !SAFE_GLOBAL.has(nextGlobal)) {
      let captures = 0;
      for (let oIdx = 0; oIdx < state.players.length; oIdx++) {
        if (oIdx === playerIdx) continue;
        const opp = state.players[oIdx];
        for (const oStep of opp.tokens) {
          if (getGlobalIndex(opp.seat, oStep) === nextGlobal) {
            captures++;
          }
        }
      }
      if (captures > 0) score += 100 * captures;
    }

    // Landing on a safe star tile
    if (nextGlobal !== null && SAFE_GLOBAL.has(nextGlobal)) {
      score += 38;
    }

    // Escaping danger vs walking into danger
    if (currGlobal !== null && isTileInDanger(state, playerIdx, currGlobal)) {
      score += 32;
    }
    if (nextGlobal !== null && isTileInDanger(state, playerIdx, nextGlobal)) {
      score -= 28;
    }

    // Prefer advancing tokens closer to home slightly
    score += Math.max(0, nextStep) * 0.45;

    if (score > bestScore) {
      bestScore = score;
      bestToken = tIdx;
    }
  }

  return bestToken;
}

export function advanceTurn(state: GameState): GameState {
  const nextIdx = (state.turnIndex + 1) % state.players.length;
  return {
    ...state,
    turnIndex: nextIdx,
    waitingForMove: false,
    lastDice: null,
    consecutiveSixes: 0,
  };
}

export function applyMove(
  state: GameState,
  playerIdx: number,
  tokenIdx: number
): { nextState: GameState; outcome: MoveOutcome } {
  const roll = state.lastDice;
  if (!state.waitingForMove || playerIdx !== state.turnIndex || roll === null) {
    return {
      nextState: state,
      outcome: { opened: false, captured: false, reachedHome: false, won: false, bonusTurn: false },
    };
  }

  const players: Player[] = state.players.map((p) => ({
    ...p,
    tokens: [...p.tokens] as [number, number, number, number],
  }));

  const p = players[playerIdx];
  const currentStep = p.tokens[tokenIdx];
  const legal = getLegalTokens(p, roll);
  if (!legal.includes(tokenIdx)) {
    return {
      nextState: state,
      outcome: { opened: false, captured: false, reachedHome: false, won: false, bonusTurn: false },
    };
  }

  let opened = false;
  let captured = false;
  let reachedHome = false;
  let bonusTurn = roll === 6;

  if (currentStep === -1) {
    p.tokens[tokenIdx] = 0;
    opened = true;
  } else {
    p.tokens[tokenIdx] = currentStep + roll;
  }

  const newStep = p.tokens[tokenIdx];
  if (newStep === HOME_STEP) {
    reachedHome = true;
    bonusTurn = true;
  } else {
    const gIdx = getGlobalIndex(p.seat, newStep);
    if (gIdx !== null && !SAFE_GLOBAL.has(gIdx)) {
      for (let oIdx = 0; oIdx < players.length; oIdx++) {
        if (oIdx === playerIdx) continue;
        const opp = players[oIdx];
        for (let otIdx = 0; otIdx < 4; otIdx++) {
          if (getGlobalIndex(opp.seat, opp.tokens[otIdx]) === gIdx) {
            opp.tokens[otIdx] = -1;
            p.captures += 1;
            captured = true;
            bonusTurn = true;
          }
        }
      }
    }
  }

  const won = p.tokens.every((t) => t === HOME_STEP);
  let nextState: GameState = {
    ...state,
    players,
    waitingForMove: false,
  };

  if (won) {
    nextState = {
      ...nextState,
      status: "finished",
      winnerSeat: p.seat,
      consecutiveSixes: 0,
    };
  } else if (!bonusTurn) {
    nextState = advanceTurn(nextState);
  } else {
    // Bonus turn: keep same turnIndex, clear lastDice so player can roll again
    // Keep consecutiveSixes only if the bonus came from rolling 6
    nextState = {
      ...nextState,
      lastDice: null,
      consecutiveSixes: roll === 6 ? state.consecutiveSixes : 0,
    };
  }

  return {
    nextState,
    outcome: { opened, captured, reachedHome, won, bonusTurn },
  };
}

export function createLocalGame(options: {
  mode: "bots" | "passAndPlay";
  playerCount: number;
  hostName: string;
  hostCity: string;
  uid: string;
  preferredSeat?: number;
  customNames?: string[];
}): GameState {
  const count = Math.min(4, Math.max(2, options.playerCount));
  const seats = getSeatsForCount(count, options.preferredSeat ?? 0);
  const players: Player[] = seats.map((seat, i) => {
    if (i === 0) {
      return {
        id: `p${seat}`,
        seat,
        name: options.hostName.trim() || "Shubham",
        city: options.hostCity.trim() || "Bengaluru",
        isBot: false,
        uid: options.uid,
        tokens: [-1, -1, -1, -1],
        sixes: 0,
        captures: 0,
        missedTurns: 0,
      };
    }
    const botPreset = DEFAULT_BOTS[(i - 1) % DEFAULT_BOTS.length];
    const customName = options.customNames?.[i]?.trim();
    return {
      id: `p${seat}`,
      seat,
      name:
        options.mode === "bots"
          ? botPreset.name
          : customName || `Player ${i + 1}`,
      city: options.mode === "bots" ? botPreset.city : "Local",
      isBot: options.mode === "bots",
      uid: options.mode === "bots" ? `bot-${seat}` : `local-p${seat}`,
      tokens: [-1, -1, -1, -1],
      sixes: 0,
      captures: 0,
      missedTurns: 0,
    };
  });

  return {
    status: "playing",
    turnIndex: 0,
    lastDice: null,
    consecutiveSixes: 0,
    waitingForMove: false,
    winnerSeat: null,
    lastEvent: null,
    lastEmoji: null,
    players,
  };
}

export function resetForRematch(state: GameState): GameState {
  return {
    ...state,
    status: "playing",
    turnIndex: 0,
    lastDice: null,
    consecutiveSixes: 0,
    waitingForMove: false,
    winnerSeat: null,
    lastEvent: null,
    players: state.players.map((p) => ({
      ...p,
      tokens: [-1, -1, -1, -1],
      sixes: 0,
      captures: 0,
      missedTurns: 0,
    })),
  };
}

export function normalizeGameState(raw: unknown): GameState | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const rawPlayers = obj.players;
  const playerList: unknown[] = Array.isArray(rawPlayers)
    ? rawPlayers
    : rawPlayers && typeof rawPlayers === "object"
      ? Object.values(rawPlayers as Record<string, unknown>)
      : [];

  if (playerList.length === 0) return null;

  const players: Player[] = playerList
    .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === "object"))
    .map((p, idx) => {
      const rawTokens = p.tokens;
      const arr = Array.isArray(rawTokens)
        ? rawTokens
        : rawTokens && typeof rawTokens === "object"
          ? [0, 1, 2, 3].map((k) => (rawTokens as Record<number, number>)[k] ?? -1)
          : [-1, -1, -1, -1];
      const tokens: [number, number, number, number] = [
        Number(arr[0] ?? -1),
        Number(arr[1] ?? -1),
        Number(arr[2] ?? -1),
        Number(arr[3] ?? -1),
      ];
      return {
        id: String(p.id ?? `p${idx}`),
        seat: typeof p.seat === "number" ? p.seat : idx,
        name: String(p.name ?? `Player ${idx + 1}`),
        city: String(p.city ?? "India"),
        isBot: Boolean(p.isBot),
        uid: String(p.uid ?? `uid-${idx}`),
        tokens,
        sixes: Number(p.sixes ?? 0),
        captures: Number(p.captures ?? 0),
        missedTurns: Number(p.missedTurns ?? 0),
      };
    });

  const status =
    obj.status === "waiting" || obj.status === "playing" || obj.status === "finished"
      ? obj.status
      : "waiting";

  return {
    status,
    turnIndex: Math.min(Math.max(0, Number(obj.turnIndex ?? 0)), Math.max(0, players.length - 1)),
    lastDice: typeof obj.lastDice === "number" ? obj.lastDice : null,
    consecutiveSixes: Number(obj.consecutiveSixes ?? 0),
    waitingForMove: Boolean(obj.waitingForMove),
    winnerSeat: typeof obj.winnerSeat === "number" ? obj.winnerSeat : null,
    lastEvent: (obj.lastEvent as GameEvent | null) ?? null,
    lastEmoji: (obj.lastEmoji as EmojiEvent | null) ?? null,
    waitingExpiresAt:
      typeof obj.waitingExpiresAt === "number" ? obj.waitingExpiresAt : null,
    players,
    updatedAt: typeof obj.updatedAt === "number" ? obj.updatedAt : undefined,
  };
}
