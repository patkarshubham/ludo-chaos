"use client";

import { useEffect, useState } from "react";
import { SEAT_COLORS, SEAT_LABELS, type GameState } from "@/lib/game-engine";

type LobbyTab = "online" | "computer" | "local";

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
  onPlayBots: (playerCount: number, preferredSeat: number) => void;
  onPlayLocal: (playerCount: number, preferredSeat: number, customNames: string[]) => void;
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
  const [activeTab, setActiveTab] = useState<LobbyTab>("online");
  const [playerCount, setPlayerCount] = useState<number>(4);
  const [preferredSeat, setPreferredSeat] = useState<number>(0);
  const [fillBotsOnline, setFillBotsOnline] = useState<boolean>(false);
  const [localNames, setLocalNames] = useState<[string, string, string, string]>([
    "",
    "Player 2",
    "Player 3",
    "Player 4",
  ]);
  const [secondsLeft, setSecondsLeft] = useState<number>(30);

  // Switch to online tab automatically when arriving via ?room= invite link or entering a waiting room
  useEffect(() => {
    if (waitingRoomCode || joinCode.trim()) {
      setActiveTab("online");
    }
  }, [waitingRoomCode, joinCode]);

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

  const updateLocalName = (idx: number, val: string) => {
    setLocalNames((prev) => {
      const next = [...prev] as [string, string, string, string];
      next[idx] = val;
      return next;
    });
  };

  return (
    <section className="lobby-card" aria-label="Game Lobby">
      <div className="lobby-hero">
        <div className="lobby-crest" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="46" height="46">
            <rect width="64" height="64" rx="14" fill="#231610" stroke="#e5bd68" strokeWidth="2.5" />
            <polygon points="8,8 32,32 8,56" fill="#df5549" />
            <polygon points="8,8 56,8 32,32" fill="#378d79" />
            <polygon points="56,8 56,56 32,32" fill="#d89b24" />
            <polygon points="8,56 32,32 56,56" fill="#3e71ab" />
            <circle cx="32" cy="32" r="10" fill="#231610" stroke="#f3d48c" strokeWidth="2" />
            <text x="32" y="36" textAnchor="middle" fontSize="11" fill="#fbbf24">
              ♛
            </text>
          </svg>
        </div>
        <div className="lobby-hero-text">
          <span className="royal-eyebrow">LUDO KING FLOW · ROYAL EDITION</span>
          <h2>Royal Ceramic Ludo</h2>
          <p>Classic rules, 15s turn timer, smart AI, live rooms &amp; 3D dice.</p>
        </div>
      </div>

      {/* Player Profile Strip */}
      <div className="profile-strip">
        <div
          className="profile-avatar"
          style={{ background: SEAT_COLORS[preferredSeat], color: "#fff" }}
          aria-hidden="true"
        >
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

      {/* Ludo King Style Mode Tabs */}
      {!waitingRoomCode && (
        <div className="mode-tabs" role="tablist" aria-label="Game Modes">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "online"}
            className={`mode-tab ${activeTab === "online" ? "active" : ""}`}
            onClick={() => setActiveTab("online")}
          >
            <span className="mode-tab-icon">🌐</span>
            <span>Play with Friends</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "computer"}
            className={`mode-tab ${activeTab === "computer" ? "active" : ""}`}
            onClick={() => setActiveTab("computer")}
          >
            <span className="mode-tab-icon">🤖</span>
            <span>Computer</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "local"}
            className={`mode-tab ${activeTab === "local" ? "active" : ""}`}
            onClick={() => setActiveTab("local")}
          >
            <span className="mode-tab-icon">👥</span>
            <span>Pass N Play</span>
          </button>
        </div>
      )}

      {/* TAB 1: PLAY WITH FRIENDS (ONLINE ROOM) */}
      {(waitingRoomCode || activeTab === "online") &&
        (!waitingRoomCode ? (
          <div className="lobby-panel" role="tabpanel">
            <div className="panel-title-row">
              <span className="panel-title">Private Live Room</span>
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
                  placeholder="ENTER 6-CHAR CODE"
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
              <p className="hint-text">
                30-second waiting window — auto-starts with Smart Bots if seats remain open.
              </p>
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
                    Start Match Now
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={onLeaveWaitingRoom}
                  >
                    Leave
                  </button>
                </div>
              </>
            ) : (
              <div className="room-code-row">
                <span className="hint-text">Connected live! Waiting for host or timer...</span>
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
        ))}

      {/* TAB 2: COMPUTER (SMART AI) */}
      {!waitingRoomCode && activeTab === "computer" && (
        <div className="lobby-panel" role="tabpanel">
          <div className="panel-title-row">
            <span className="panel-title">Choose Your Color</span>
            <span className="hint-text">{SEAT_LABELS[preferredSeat]}</span>
          </div>
          <div className="color-picker" role="group" aria-label="Choose token color">
            {SEAT_COLORS.map((color, seat) => (
              <button
                key={seat}
                type="button"
                className={`color-swatch ${preferredSeat === seat ? "active" : ""}`}
                style={{ background: color }}
                onClick={() => setPreferredSeat(seat)}
                aria-label={`Choose ${SEAT_LABELS[seat]}`}
                title={SEAT_LABELS[seat]}
              >
                {preferredSeat === seat && <span className="swatch-check">✓</span>}
              </button>
            ))}
          </div>

          <div className="count-picker">
            <span>Players</span>
            <div className="count-pills" role="group" aria-label="Player count">
              {[2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`count-pill ${playerCount === n ? "active" : ""}`}
                  onClick={() => setPlayerCount(n)}
                >
                  {n}P
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            className="btn btn-gold"
            onClick={() => onPlayBots(playerCount, preferredSeat)}
          >
            Play vs Smart Bots ({playerCount}P)
          </button>
        </div>
      )}

      {/* TAB 3: PASS N PLAY (LOCAL MULTIPLAYER) */}
      {!waitingRoomCode && activeTab === "local" && (
        <div className="lobby-panel" role="tabpanel">
          <div className="count-picker">
            <span>Players</span>
            <div className="count-pills" role="group" aria-label="Local player count">
              {[2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`count-pill ${playerCount === n ? "active" : ""}`}
                  onClick={() => setPlayerCount(n)}
                >
                  {n}P
                </button>
              ))}
            </div>
          </div>

          <div className="local-names-grid">
            {Array.from({ length: playerCount - 1 }, (_, i) => i + 1).map((pIdx) => (
              <input
                key={pIdx}
                id={`localPlayer${pIdx + 1}`}
                name={`localPlayer${pIdx + 1}`}
                type="text"
                maxLength={14}
                placeholder={`Player ${pIdx + 1} Name`}
                value={localNames[pIdx]}
                onChange={(e) => updateLocalName(pIdx, e.target.value)}
                aria-label={`Player ${pIdx + 1} Name`}
              />
            ))}
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() =>
              onPlayLocal(playerCount, preferredSeat, [
                playerName.trim() || "Shubham",
                localNames[1],
                localNames[2],
                localNames[3],
              ])
            }
          >
            Start Pass N Play ({playerCount} Humans)
          </button>
        </div>
      )}
    </section>
  );
}
