"use client";

import { HOME_STEP, SEAT_COLORS, type Player } from "@/lib/game-engine";

interface PlayerDockProps {
  seat: number;
  player: Player | undefined;
  isActive: boolean;
  bubbleText: string | null;
}

export function PlayerDock({ seat, player, isActive }: PlayerDockProps) {
  if (!player) {
    return <div className="player-dock empty">Open Seat</div>;
  }

  const color = SEAT_COLORS[seat];
  const homeCount = player.tokens.filter((t) => t >= HOME_STEP).length;

  return (
    <div
      className={`player-dock ${isActive ? "active" : ""}`}
      style={{
        borderColor: isActive ? color : "rgba(232, 194, 112, 0.2)",
        boxShadow: isActive
          ? `0 0 0 1px ${color}, 0 8px 22px rgba(0, 0, 0, 0.36)`
          : undefined,
      }}
    >
      <div className="dock-avatar" style={{ background: color }}>
        {player.name.charAt(0).toUpperCase()}
      </div>
      <div className="dock-info">
        <div className="dock-header-row">
          <span className="dock-name">
            {player.name}
            {player.isBot ? " 🤖" : ""}
          </span>
          {isActive && (
            <span className="dock-turn-pill" style={{ background: color }}>
              TURN
            </span>
          )}
        </div>
        <div className="dock-meta">
          <span>📍 {player.city}</span>
          {player.captures > 0 && <span>💀 {player.captures}</span>}
          {player.sixes > 0 && <span>🎲 {player.sixes}</span>}
        </div>
        <div className="dock-dots" aria-label={`${homeCount} of 4 tokens home`}>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={`dot ${i < homeCount ? "home" : ""}`} />
          ))}
        </div>
      </div>
    </div>
  );
}
