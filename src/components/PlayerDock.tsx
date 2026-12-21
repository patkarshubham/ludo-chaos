"use client";

import { HOME_STEP, SEAT_COLORS, type Player } from "@/lib/game-engine";

interface PlayerDockProps {
  seat: number;
  player: Player | undefined;
  isActive: boolean;
  turnSecondsLeft?: number;
  maxTurnSeconds?: number;
}

export function PlayerDock({
  seat,
  player,
  isActive,
  turnSecondsLeft = 15,
  maxTurnSeconds = 15,
}: PlayerDockProps) {
  if (!player) {
    return <div className="player-dock empty">Open Seat</div>;
  }

  const color = SEAT_COLORS[seat];
  const homeCount = player.tokens.filter((t) => t >= HOME_STEP).length;
  const livesLeft = Math.max(0, 3 - (player.missedTurns ?? 0));
  const timerPct = Math.min(100, Math.max(0, (turnSecondsLeft / maxTurnSeconds) * 100));
  const isUrgent = isActive && !player.isBot && turnSecondsLeft <= 5;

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
            <span
              className={`dock-turn-pill ${isUrgent ? "urgent" : ""}`}
              style={{ background: isUrgent ? "#dc2626" : color }}
            >
              {player.isBot ? "BOT" : `${turnSecondsLeft}s`}
            </span>
          )}
        </div>
        <div className="dock-meta">
          <span>📍 {player.city}</span>
          {player.captures > 0 && <span>💀 {player.captures}</span>}
          {!player.isBot && (
            <span className="dock-lives" title={`${livesLeft} auto-play lives left`}>
              {[0, 1, 2].map((i) => (
                <span key={i} className={`life-pip ${i < livesLeft ? "alive" : ""}`} />
              ))}
            </span>
          )}
        </div>
        <div className="dock-dots" aria-label={`${homeCount} of 4 tokens home`}>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={`dot ${i < homeCount ? "home" : ""}`} />
          ))}
        </div>
      </div>

      {/* Ludo King style 15s Turn Timer Bar */}
      {isActive && !player.isBot && (
        <div className="dock-timer-track" aria-hidden="true">
          <div
            className={`dock-timer-fill ${isUrgent ? "urgent" : ""}`}
            style={{
              width: `${timerPct}%`,
              background: isUrgent ? "#ef4444" : color,
            }}
          />
        </div>
      )}
    </div>
  );
}
