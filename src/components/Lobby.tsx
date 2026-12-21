"use client";

import { useEffect, useState } from "react";
import type { GameState } from "@/lib/game-engine";

interface LobbyProps {
  playerName: string;
  playerCity: string;
  joinCode: string;
  isOnlineConnected: boolean;
  waitingRoomCode: string | null;
  waitingState: GameState | null;
  isHost: boolean;
  busy: boolean;
  onNameChange: (v: string) => void;
  onCityChange: (v: string) => void;
  onJoinCodeChange: (v: string) => void;
  onCreateRoom: () => void;
  onJoinRoom: () => void;
  onCopyInvite: () => void;
  onStartOnline: (fillWithBots: boolean) => void;
  onLeaveWaitingRoom: () => void;
  onPlayBots: (playerCount: number) => void;
  onPlayLocal: (playerCount: number) => void;
}

export function Lobby({
  playerName,
  playerCity,
  joinCode,
  isOnlineConnected,
  waitingRoomCode,
  waitingState,
  isHost,
  busy,
  onNameChange,
  onCityChange,
  onJoinCodeChange,
  onCreateRoom,
  onJoinRoom,
  onCopyInvite,
  onStartOnline,
  onLeaveWaitingRoom,
  onPlayBots,
  onPlayLocal,
}: LobbyProps) {
  const [playerCount, setPlayerCount] = useState<number>(4);
  const [fillBotsOnline, setFillBotsOnline] = useState<boolean>(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(30);

  useEffect(() => {
    const expiresAt = waitingState?.waitingExpiresAt;
    if (!waitingRoomCode || !expiresAt) {
      setSecondsLeft(30);
      return;
    }
    const update = () => {
      const remaining = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
      setSecondsLeft(remaining);
    };
    update();
    const id = window.setInterval(update, 250);
    return () => window.clearInterval(id);
  }, [waitingRoomCode, waitingState?.waitingExpiresAt]);

  const timerPct = Math.min(100, Math.max(0, (secondsLeft / 30) * 100));

  const previewInitial = (playerName.trim() || "S").charAt(0).toUpperCase();

  return (
    <section className="lobby-card" aria-label="Game Lobby">
      <div className="lobby-hero">
        <div className="lobby-crest" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="44" height="44">
            <rect width="64" height="64" rx="14" fill="#231610" stroke="#e5bd68" strokeWidth="2.5" />
            <polygon points="8,8 32,32 8,56" fill="#df5b50" />
            <polygon points="8,8 56,8 32,32" fill="#418d7b" />
            <polygon points="56,8 56,56 32,32" fill="#d89b28" />
            <polygon points="8,56 32,32 56,56" fill="#4674a8" />
            <circle cx="32" cy="32" r="10" fill="#231610" stroke="#f3d48c" strokeWidth="2" />
            <text x="32" y="36" textAnchor="middle" fontSize="11" fill="#fbbf24">
              ♛
            </text>
          </svg>
        </div>
        <div className="lobby-hero-text">
          <span className="royal-eyebrow">ROYAL EDITION · LIVE MULTIPLAYER</span>
          <h2>Royal Ceramic Ludo</h2>
          <p>Real-time rooms, smart AI bots, 3D ceramic dice &amp; Hinglish chaos.</p>
        </div>
      </div>

      <div className="profile-strip">
        <div className="profile-avatar" aria-hidden="true">
          {previewInitial}
        </div>
        <div className="field-row">
          <input
            id="playerName"
            name="playerName"
            type="text"
            placeholder="Your Name (e.g. Shubham)"
            maxLength={14}
            value={playerName}
            onChange={(e) => onNameChange(e.target.value)}
            aria-label="Your Name"
          />
          <input
            id="playerCity"
            name="playerCity"
            type="text"
            placeholder="City (e.g. Bengaluru)"
            maxLength={16}
            value={playerCity}
            onChange={(e) => onCityChange(e.target.value)}
            aria-label="Your City"
          />
        </div>
      </div>

      {!waitingRoomCode ? (
        <div className="lobby-panel">
          <div className="panel-title-row">
            <span className="panel-title">Live Online Room</span>
            <span className={`live-dot-tag ${isOnlineConnected ? "online" : ""}`}>
              {isOnlineConnected ? "● Live Ready" : "○ Reconnecting"}
            </span>
          </div>
          <div className="lobby-actions">
            <button
              type="button"
              className="btn btn-gold"
              onClick={onCreateRoom}
              disabled={busy}
            >
              {busy ? "Creating Room..." : "Create Live Online Room"}
            </button>
            <div className="join-group">
              <input
                id="roomCode"
                name="roomCode"
                type="text"
                placeholder="ENTER ROOM CODE"
                maxLength={6}
                value={joinCode}
                onChange={(e) => onJoinCodeChange(e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && joinCode.trim()) onJoinRoom();
                }}
                aria-label="Room Code"
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onJoinRoom}
                disabled={busy || !joinCode.trim()}
              >
                Join
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="waiting-box">
          <div className="room-code-row">
            <span>
              Room Code: <strong className="room-code-badge">{waitingRoomCode}</strong>
            </span>
            <button type="button" className="btn btn-gold btn-small" onClick={onCopyInvite}>
              Copy Invite Link
            </button>
          </div>

          <div className="waiting-timer-box" role="status" aria-live="polite">
            <div className="waiting-timer-header">
              <span>⏱ Waiting Window (30s)</span>
              <strong className="waiting-timer-sec">
                {secondsLeft > 0 ? `${secondsLeft}s` : "Starting..."}
              </strong>
            </div>
            <div className="waiting-timer-bar">
              <div className="waiting-timer-fill" style={{ width: `${timerPct}%` }} />
            </div>
          </div>
          <ul className="waiting-list">
            {waitingState?.players.map((p, idx) => (
              <li key={p.id}>
                <span className="waiting-check">✓</span>
                <strong>{p.name}</strong>
                <span className="waiting-city">📍 {p.city}</span>
                {idx === 0 && <span className="host-tag">HOST</span>}
              </li>
            ))}
          </ul>

          {isHost ? (
            <>
              {(waitingState?.players.length ?? 0) < 4 && (
                <label className="waiting-toggle">
                  <input
                    type="checkbox"
                    checked={fillBotsOnline}
                    onChange={(e) => setFillBotsOnline(e.target.checked)}
                  />
                  <span>Fill remaining seats with Smart Bots (4P)</span>
                </label>
              )}
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-gold"
                  onClick={() => onStartOnline(fillBotsOnline)}
                  disabled={!fillBotsOnline && (waitingState?.players.length ?? 0) < 2}
                >
                  Start Live Match
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={onLeaveWaitingRoom}
                >
                  Leave
                </button>
              </div>
              {!fillBotsOnline && (waitingState?.players.length ?? 0) < 2 && (
                <p className="hint-text">
                  Share the invite link with a friend (or open in another tab) to join!
                </p>
              )}
            </>
          ) : (
            <div className="room-code-row">
              <span className="hint-text">Connected live! Waiting for host to start...</span>
              <button
                type="button"
                className="btn btn-outline btn-small"
                onClick={onLeaveWaitingRoom}
              >
                Leave
              </button>
            </div>
          )}
        </div>
      )}

      <div className="divider">
        <span>OR PLAY INSTANTLY</span>
      </div>

      <div className="lobby-panel">
        <div className="count-picker">
          <span>Match Size</span>
          <div className="count-pills" role="group" aria-label="Player count">
            {[2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                className={`count-pill ${playerCount === n ? "active" : ""}`}
                onClick={() => setPlayerCount(n)}
              >
                {n} Players
              </button>
            ))}
          </div>
        </div>

        <div className="local-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onPlayBots(playerCount)}
          >
            Play vs Smart Bots ({playerCount}P)
          </button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => onPlayLocal(playerCount)}
          >
            Pass &amp; Play ({playerCount} Humans)
          </button>
        </div>
      </div>
    </section>
  );
}
