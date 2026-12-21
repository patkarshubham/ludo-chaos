"use client";

import { useMemo } from "react";
import {
  HOME_STEP,
  MAIN_PATH,
  SAFE_GLOBAL,
  START_INDEX,
  getLegalTokens,
  getTokenCoord,
  type GameState,
  type Player,
} from "@/lib/game-engine";

export interface ActiveHop {
  seat: number;
  tokenIdx: number;
  step: number;
  hopSeq: number;
}

export interface TileEffect {
  id: number;
  r: number;
  c: number;
  kind: "land" | "capture" | "home";
}

interface LudoBoardProps {
  state: GameState;
  canControlCurrentTurn: boolean;
  activeHop: ActiveHop | null;
  tileEffect: TileEffect | null;
  onMoveToken: (playerIdx: number, tokenIdx: number) => void;
}

const START_COORD_TO_SEAT = new Map<string, number>(
  START_INDEX.map((pathIdx, seat) => {
    const [r, c] = MAIN_PATH[pathIdx];
    return [`${r},${c}`, seat];
  })
);

const HOME_ENTRY_ARROWS: Record<string, { seat: number; symbol: string }> = {
  "7,0": { seat: 0, symbol: "→" },
  "0,7": { seat: 1, symbol: "↓" },
  "7,14": { seat: 2, symbol: "←" },
  "14,7": { seat: 3, symbol: "↑" },
};

const START_ARROWS: Record<number, string> = {
  0: "→",
  1: "↓",
  2: "←",
  3: "↑",
};

const SAFE_COORDS = new Set<string>(
  Array.from(SAFE_GLOBAL).map((idx) => {
    const [r, c] = MAIN_PATH[idx];
    return `${r},${c}`;
  })
);

// Exact percentage centers for the 4 recessed nests inside each 6x6 corner yard
const YARD_ORIGINS: readonly [number, number][] = [
  [0, 0],
  [0, 9],
  [9, 9],
  [9, 0],
];

const NEST_LOCAL_OFFSETS: readonly [number, number][] = [
  [1.93, 1.93],
  [1.93, 4.07],
  [4.07, 1.93],
  [4.07, 4.07],
];

const HOME_TRIANGLE_CENTERS: readonly [number, number][] = [
  [7.5, 6.75],
  [6.75, 7.5],
  [7.5, 8.25],
  [8.25, 7.5],
];

const MULTI_OFFSETS: readonly [number, number][] = [
  [-1.25, -1.25],
  [1.25, -1.25],
  [-1.25, 1.25],
  [1.25, 1.25],
];

function getTokenPercentPos(
  seat: number,
  step: number,
  tokenIdx: number
): { top: number; left: number; coordKey: string | null } {
  if (step === -1) {
    const [oy, ox] = YARD_ORIGINS[seat];
    const [dy, dx] = NEST_LOCAL_OFFSETS[tokenIdx];
    return {
      top: ((oy + dy) / 15) * 100,
      left: ((ox + dx) / 15) * 100,
      coordKey: null,
    };
  }
  if (step >= HOME_STEP) {
    const [hy, hx] = HOME_TRIANGLE_CENTERS[seat];
    return {
      top: (hy / 15) * 100,
      left: (hx / 15) * 100,
      coordKey: null,
    };
  }
  const [r, c] = getTokenCoord(seat, step, tokenIdx);
  return {
    top: ((r + 0.5) / 15) * 100,
    left: ((c + 0.5) / 15) * 100,
    coordKey: `${r},${c}`,
  };
}

interface TrackCellDef {
  r: number;
  c: number;
  key: string;
  classes: string;
  isStar: boolean;
  startSeat: number | null;
  entryArrow: { seat: number; symbol: string } | null;
}

const TRACK_CELLS: TrackCellDef[] = [];
for (let r = 0; r < 15; r++) {
  for (let c = 0; c < 15; c++) {
    const inYard =
      (r <= 5 && c <= 5) ||
      (r <= 5 && c >= 9) ||
      (r >= 9 && c >= 9) ||
      (r >= 9 && c <= 5);
    const inCenter = r >= 6 && r <= 8 && c >= 6 && c <= 8;
    if (inYard || inCenter) continue;

    const key = `${r},${c}`;
    const cls = ["track-cell"];

    if (r === 7 && c >= 1 && c <= 5) cls.push("home-lane-0");
    if (c === 7 && r >= 1 && r <= 5) cls.push("home-lane-1");
    if (r === 7 && c >= 9 && c <= 13) cls.push("home-lane-2");
    if (c === 7 && r >= 9 && r <= 13) cls.push("home-lane-3");

    const startSeat = START_COORD_TO_SEAT.get(key) ?? null;
    if (startSeat !== null) cls.push(`start-tile-${startSeat}`);

    const isStar = SAFE_COORDS.has(key) && startSeat === null;
    if (isStar) cls.push("safe-star-tile");

    const entryArrow = HOME_ENTRY_ARROWS[key] ?? null;

    TRACK_CELLS.push({
      r,
      c,
      key,
      classes: cls.join(" "),
      isStar,
      startSeat,
      entryArrow,
    });
  }
}

const YARD_CONFIGS = [
  { seat: 0, gridRow: "1 / 7", gridColumn: "1 / 7" },
  { seat: 1, gridRow: "1 / 7", gridColumn: "10 / 16" },
  { seat: 2, gridRow: "10 / 16", gridColumn: "10 / 16" },
  { seat: 3, gridRow: "10 / 16", gridColumn: "1 / 7" },
] as const;

export function LudoBoard({
  state,
  canControlCurrentTurn,
  activeHop,
  tileEffect,
  onMoveToken,
}: LudoBoardProps) {
  const currentPlayer = state.players[state.turnIndex];

  const legalSet = useMemo(() => {
    if (
      !state.waitingForMove ||
      !state.lastDice ||
      !currentPlayer ||
      !canControlCurrentTurn ||
      activeHop !== null
    ) {
      return new Set<number>();
    }
    return new Set(getLegalTokens(currentPlayer, state.lastDice));
  }, [state.waitingForMove, state.lastDice, currentPlayer, canControlCurrentTurn, activeHop]);

  const homeCounts = useMemo(() => {
    const counts: [number, number, number, number] = [0, 0, 0, 0];
    state.players.forEach((p) => {
      counts[p.seat] = p.tokens.filter((t) => t >= HOME_STEP).length;
    });
    return counts;
  }, [state.players]);

  // Build persistent token render list with live hop override & smooth multi-token stacking
  const renderedTokens = useMemo(() => {
    interface TokenItem {
      player: Player;
      playerIdx: number;
      tokenIdx: number;
      step: number;
      top: number;
      left: number;
      coordKey: string | null;
      isHopping: boolean;
      hopSeq: number;
      selectable: boolean;
    }

    const items: TokenItem[] = [];
    const byCell = new Map<string, TokenItem[]>();

    state.players.forEach((player, playerIdx) => {
      player.tokens.forEach((rawStep, tokenIdx) => {
        const isHopping = Boolean(
          activeHop && activeHop.seat === player.seat && activeHop.tokenIdx === tokenIdx
        );
        const step = isHopping && activeHop ? activeHop.step : rawStep;
        const pos = getTokenPercentPos(player.seat, step, tokenIdx);
        const selectable = playerIdx === state.turnIndex && legalSet.has(tokenIdx);

        const item: TokenItem = {
          player,
          playerIdx,
          tokenIdx,
          step,
          top: pos.top,
          left: pos.left,
          coordKey: pos.coordKey,
          isHopping,
          hopSeq: isHopping && activeHop ? activeHop.hopSeq : 0,
          selectable,
        };
        items.push(item);

        if (pos.coordKey) {
          const list = byCell.get(pos.coordKey) ?? [];
          list.push(item);
          byCell.set(pos.coordKey, list);
        }
      });
    });

    return items.map((item) => {
      let offsetX = 0;
      let offsetY = 0;
      let stacked = false;
      if (item.coordKey) {
        const group = byCell.get(item.coordKey);
        if (group && group.length > 1) {
          stacked = true;
          const idxInGroup = group.indexOf(item);
          const [ox, oy] = MULTI_OFFSETS[idxInGroup % MULTI_OFFSETS.length];
          offsetX = ox;
          offsetY = oy;
        }
      }
      return {
        ...item,
        top: item.top + offsetY,
        left: item.left + offsetX,
        stacked,
      };
    });
  }, [state.players, state.turnIndex, activeHop, legalSet]);

  return (
    <div className="board-bezel">
      <div className="board-brass-frame">
        <div className="board" role="grid" aria-label="Ludo Board">
          {/* 4 Handcrafted Solid Corner Yards */}
          {YARD_CONFIGS.map(({ seat, gridRow, gridColumn }) => {
            const isActiveYard = currentPlayer?.seat === seat && state.status === "playing";
            return (
              <div
                key={`yard-${seat}`}
                className={`board-yard board-yard-${seat} ${isActiveYard ? "yard-active" : ""}`}
                style={{ gridRow, gridColumn }}
              >
                <div className="yard-inner-card">
                  <div className="yard-nest-grid">
                    {[0, 1, 2, 3].map((tokenIdx) => (
                      <div key={tokenIdx} className={`yard-nest yard-nest-${seat}`} />
                    ))}
                  </div>
                </div>
              </div>
            );
          })}

          {/* 72 Track & Home Lane Tiles */}
          {TRACK_CELLS.map(({ r, c, key, classes, isStar, startSeat, entryArrow }) => (
            <div
              key={key}
              className={classes}
              style={{ gridRow: r + 1, gridColumn: c + 1 }}
            >
              {startSeat !== null && (
                <span className="tile-start-mark" aria-hidden="true">
                  {START_ARROWS[startSeat]}
                </span>
              )}
              {isStar && (
                <span className="tile-star-mark" aria-hidden="true">
                  ★
                </span>
              )}
              {entryArrow && (
                <span
                  className={`tile-entry-arrow entry-arrow-${entryArrow.seat}`}
                  aria-hidden="true"
                >
                  {entryArrow.symbol}
                </span>
              )}
            </div>
          ))}

          {/* Center 3x3 Royal Home Triangles */}
          <div
            className="board-center-home"
            style={{ gridRow: "7 / 10", gridColumn: "7 / 10" }}
            aria-label="Center Home"
          >
            <svg className="home-triangles-svg" viewBox="0 0 100 100" aria-hidden="true">
              <defs>
                <linearGradient id="tri0" x1="0%" y1="0%" x2="100%" y2="50%">
                  <stop offset="0%" stopColor="#d95f54" />
                  <stop offset="100%" stopColor="#eb867c" />
                </linearGradient>
                <linearGradient id="tri1" x1="50%" y1="0%" x2="50%" y2="100%">
                  <stop offset="0%" stopColor="#4c8c7c" />
                  <stop offset="100%" stopColor="#72b3a3" />
                </linearGradient>
                <linearGradient id="tri2" x1="100%" y1="50%" x2="0%" y2="50%">
                  <stop offset="0%" stopColor="#cf962e" />
                  <stop offset="100%" stopColor="#e8bc62" />
                </linearGradient>
                <linearGradient id="tri3" x1="50%" y1="100%" x2="50%" y2="0%">
                  <stop offset="0%" stopColor="#4c75a3" />
                  <stop offset="100%" stopColor="#77a0cc" />
                </linearGradient>
              </defs>
              <polygon points="0,0 50,50 0,100" fill="url(#tri0)" stroke="#fdfaf3" strokeWidth="1.5" />
              <polygon points="0,0 100,0 50,50" fill="url(#tri1)" stroke="#fdfaf3" strokeWidth="1.5" />
              <polygon points="100,0 100,100 50,50" fill="url(#tri2)" stroke="#fdfaf3" strokeWidth="1.5" />
              <polygon points="0,100 50,50 100,100" fill="url(#tri3)" stroke="#fdfaf3" strokeWidth="1.5" />
              <circle cx="50" cy="50" r="14" fill="#3e2c23" stroke="#e8bc62" strokeWidth="2" />
              <text x="50" y="54.5" textAnchor="middle" fontSize="13" fill="#fbbf24">
                ♛
              </text>
            </svg>

            {homeCounts[0] > 0 && (
              <span className="home-count-badge home-badge-0" title={`${homeCounts[0]} finished`}>
                {homeCounts[0]}
              </span>
            )}
            {homeCounts[1] > 0 && (
              <span className="home-count-badge home-badge-1" title={`${homeCounts[1]} finished`}>
                {homeCounts[1]}
              </span>
            )}
            {homeCounts[2] > 0 && (
              <span className="home-count-badge home-badge-2" title={`${homeCounts[2]} finished`}>
                {homeCounts[2]}
              </span>
            )}
            {homeCounts[3] > 0 && (
              <span className="home-count-badge home-badge-3" title={`${homeCounts[3]} finished`}>
                {homeCounts[3]}
              </span>
            )}
          </div>

          {/* Landing / Capture Ripple Effect Layer */}
          {tileEffect && (
            <div
              key={tileEffect.id}
              className={`tile-ripple tile-ripple-${tileEffect.kind}`}
              style={{
                top: `${((tileEffect.r + 0.5) / 15) * 100}%`,
                left: `${((tileEffect.c + 0.5) / 15) * 100}%`,
              }}
              aria-hidden="true"
            />
          )}

          {/* Persistent GPU-Accelerated Floating Token Layer */}
          <div className="token-overlay">
            {renderedTokens.map((item) => {
              const isFinished = item.step >= HOME_STEP;
              const isYard = item.step === -1;
              return (
                <div
                  key={`${item.player.seat}-${item.tokenIdx}`}
                  className={[
                    "token-anchor",
                    isYard ? "token-in-yard" : "",
                    item.stacked ? "token-stacked" : "",
                    item.isHopping ? "token-moving" : "",
                    item.selectable ? "token-selectable-anchor" : "",
                    isFinished ? "token-finished" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  style={{
                    top: `${item.top}%`,
                    left: `${item.left}%`,
                  }}
                >
                  <button
                    key={item.isHopping ? `hop-${item.hopSeq}` : "idle"}
                    type="button"
                    className={[
                      "goli",
                      `goli-${item.player.seat}`,
                      item.selectable ? "selectable" : "",
                      item.isHopping ? "goli-hopping" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    onClick={
                      item.selectable
                        ? () => onMoveToken(item.playerIdx, item.tokenIdx)
                        : undefined
                    }
                    disabled={!item.selectable}
                    aria-label={`${item.player.name} token ${item.tokenIdx + 1}`}
                  >
                    <span className="goli-rim" aria-hidden="true" />
                    <span className="goli-face" aria-hidden="true">
                      <span className="goli-eye" />
                      <span className="goli-eye" />
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
