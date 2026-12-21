"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  HOME_STEP,
  SEAT_COLORS,
  advanceTurn,
  applyMove,
  chooseSmartBotToken,
  createLocalGame,
  getLegalTokens,
  getRankedStandings,
  getTokenCoord,
  resetForRematch,
  type GameEvent,
  type GameState,
} from "@/lib/game-engine";
import { pickCommentary, type CommentaryKey } from "@/lib/commentary";
import { SFX, setSoundMuted } from "@/lib/sound";
import {
  createOnlineRoom,
  getFallbackUid,
  joinOnlineRoom,
  sendOnlineEmoji,
  startOnlineMatch,
  subscribeConnection,
  subscribeRoom,
  syncRoomState,
} from "@/lib/firebase";
import { Lobby } from "./Lobby";
import { LudoBoard, type ActiveHop, type TileEffect } from "./LudoBoard";
import { DiceCube } from "./DiceCube";
import { PlayerDock } from "./PlayerDock";

interface FloatingEmoji {
  id: number;
  emoji: string;
  left: number;
}

interface ToastMessage {
  id: number;
  text: string;
  isError?: boolean;
}

const EMOJI_CHOICES = ["😂", "🔥", "😭", "😎", "👏", "💀"] as const;
const QUICK_CHATS = [
  "Good Luck! 🍀",
  "Nice Move! 👏",
  "Hurry Up! ⏱",
  "Oops! 😅",
  "Sorry! 🙏",
  "Well Played! 🏆",
] as const;

const TURN_LIMIT_SECONDS = 15;
const RANK_MEDALS = ["🥇", "🥈", "🥉", "4️⃣"];

export function LudoGame() {
  const searchParams = useSearchParams();

  const [myUid, setMyUid] = useState<string>(() => getFallbackUid());
  const [onlineConnected, setOnlineConnected] = useState(false);
  const [isOnlineGame, setIsOnlineGame] = useState(false);
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [myPlayerIndex, setMyPlayerIndex] = useState<number>(0);

  const [playerName, setPlayerName] = useState("");
  const [playerCity, setPlayerCity] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [busy, setBusy] = useState(false);

  const [gameState, setGameState] = useState<GameState | null>(null);
  const [diceFace, setDiceFace] = useState<number>(1);
  const [rolling, setRolling] = useState(false);
  const [muted, setMuted] = useState(false);
  const [turnSecondsLeft, setTurnSecondsLeft] = useState<number>(TURN_LIMIT_SECONDS);
  const [showQuickChat, setShowQuickChat] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  const [commentaryText, setCommentaryText] = useState<string | null>(null);
  const [doubleSixText, setDoubleSixText] = useState<string | null>(null);
  const [floatingEmojis, setFloatingEmojis] = useState<FloatingEmoji[]>([]);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [activeHop, setActiveHop] = useState<ActiveHop | null>(null);
  const [tileEffect, setTileEffect] = useState<TileEffect | null>(null);

  const stateRef = useRef<GameState | null>(null);
  const rollingRef = useRef(false);
  const animatingRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const roomUnsubRef = useRef<(() => void) | null>(null);
  const lastEventTsRef = useRef<number>(0);
  const lastEmojiTsRef = useRef<number>(0);
  const emojiSeqRef = useRef<number>(1);

  stateRef.current = gameState;

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const showToast = useCallback(
    (text: string, isError = false) => {
      const id = Date.now();
      setToast({ id, text, isError });
      schedule(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 2800);
    },
    [schedule]
  );

  const launchEmoji = useCallback(
    (emoji: string, count = 2) => {
      const items: FloatingEmoji[] = [];
      for (let i = 0; i < count; i++) {
        items.push({
          id: emojiSeqRef.current++,
          emoji,
          left: 18 + Math.random() * 64,
        });
      }
      setFloatingEmojis((prev) => [...prev, ...items]);
      const ids = new Set(items.map((x) => x.id));
      schedule(() => {
        setFloatingEmojis((prev) => prev.filter((x) => !ids.has(x.id)));
      }, 1850);
    },
    [schedule]
  );

  const triggerCommentary = useCallback(
    (text: string) => {
      setCommentaryText(text);
      schedule(() => {
        setCommentaryText((curr) => (curr === text ? null : curr));
      }, 2600);
    },
    [schedule]
  );

  const triggerDoubleSix = useCallback(
    (text: string) => {
      setDoubleSixText(text);
      launchEmoji("🔥", 5);
      schedule(() => {
        setDoubleSixText((curr) => (curr === text ? null : curr));
      }, 2800);
    },
    [launchEmoji, schedule]
  );

  const triggerTileEffect = useCallback(
    (r: number, c: number, kind: TileEffect["kind"]) => {
      const id = Date.now() + Math.random();
      setTileEffect({ id, r, c, kind });
      schedule(() => {
        setTileEffect((curr) => (curr?.id === id ? null : curr));
      }, 620);
    },
    [schedule]
  );

  useEffect(() => {
    let active = true;
    const unsubConn = subscribeConnection((connected) => {
      if (active) setOnlineConnected(connected);
    });
    return () => {
      active = false;
      unsubConn();
      roomUnsubRef.current?.();
      clearAllTimers();
    };
  }, [clearAllTimers]);

  useEffect(() => {
    const codeFromUrl = searchParams.get("room");
    if (codeFromUrl) {
      setJoinCode(codeFromUrl.toUpperCase());
    }
  }, [searchParams]);

  const commitState = useCallback(
    (next: GameState, syncOnline = isOnlineGame) => {
      stateRef.current = next;
      setGameState(next);
      if (syncOnline && roomCode) {
        syncRoomState(roomCode, next).catch(() => {});
      }
    },
    [isOnlineGame, roomCode]
  );

  const handleMoveToken = useCallback(
    (playerIdx: number, tokenIdx: number) => {
      const curr = stateRef.current;
      if (
        !curr ||
        curr.status !== "playing" ||
        !curr.waitingForMove ||
        curr.lastDice === null ||
        animatingRef.current
      ) {
        return;
      }
      if (playerIdx !== curr.turnIndex) return;

      const movingPlayer = curr.players[playerIdx];
      const roll = curr.lastDice;
      const legal = getLegalTokens(movingPlayer, roll);
      if (!legal.includes(tokenIdx)) return;

      const startStep = movingPlayer.tokens[tokenIdx];
      const isOpening = startStep === -1;
      const hopSteps: number[] = isOpening
        ? [0]
        : Array.from({ length: roll }, (_, i) => startStep + i + 1);

      const hopIntervalMs = isOpening ? 240 : 155;
      animatingRef.current = true;

      hopSteps.forEach((step, idx) => {
        schedule(() => {
          setActiveHop({
            seat: movingPlayer.seat,
            tokenIdx,
            step,
            hopSeq: idx + 1,
          });
          if (isOpening) {
            SFX.open();
          } else {
            SFX.hop(idx);
          }
        }, idx * hopIntervalMs);
      });

      const finishDelay = hopSteps.length * hopIntervalMs + 60;
      schedule(() => {
        const latest = stateRef.current;
        animatingRef.current = false;
        setActiveHop(null);
        if (!latest || latest.status !== "playing" || !latest.waitingForMove) return;

        const { nextState, outcome } = applyMove(latest, playerIdx, tokenIdx);
        if (nextState === latest) return;

        const finalStep = hopSteps[hopSteps.length - 1];
        const [destR, destC] = getTokenCoord(movingPlayer.seat, finalStep, tokenIdx);
        if (outcome.captured) {
          triggerTileEffect(destR, destC, "capture");
        } else if (outcome.reachedHome) {
          triggerTileEffect(7, 7, "home");
        } else {
          triggerTileEffect(destR, destC, "land");
        }

        let event: GameEvent | null = null;
        if (outcome.won) {
          SFX.win();
          launchEmoji("🏆", 8);
          event = {
            type: "win",
            text: `${movingPlayer.name} wins the match! 🏆`,
            playerSeat: movingPlayer.seat,
            ts: Date.now(),
          };
        } else if (outcome.reachedHome) {
          SFX.home();
          const text = pickCommentary("home");
          triggerCommentary(text);
          event = { type: "home", text, playerSeat: movingPlayer.seat, ts: Date.now() };
        } else if (outcome.captured) {
          SFX.capture();
          const text = pickCommentary("capture");
          triggerCommentary(text);
          event = { type: "capture", text, playerSeat: movingPlayer.seat, ts: Date.now() };
        } else if (outcome.opened) {
          const text = pickCommentary("open");
          triggerCommentary(text);
          event = { type: "open", text, playerSeat: movingPlayer.seat, ts: Date.now() };
        }

        const finalState: GameState = event ? { ...nextState, lastEvent: event } : nextState;
        if (event) lastEventTsRef.current = event.ts;
        commitState(finalState);
      }, finishDelay);
    },
    [commitState, launchEmoji, schedule, triggerCommentary, triggerTileEffect]
  );

  const handleRollDice = useCallback(
    (forceAuto = false) => {
      const curr = stateRef.current;
      if (
        !curr ||
        curr.status !== "playing" ||
        curr.waitingForMove ||
        rollingRef.current ||
        animatingRef.current
      ) {
        return;
      }

      const currentPlayer = curr.players[curr.turnIndex];
      if (!currentPlayer) return;
      if (!forceAuto) {
        if (isOnlineGame && !currentPlayer.isBot && currentPlayer.uid !== myUid) return;
        if (isOnlineGame && currentPlayer.isBot && myPlayerIndex !== 0) return;
      }

      rollingRef.current = true;
      setRolling(true);
      SFX.roll();

      schedule(() => {
        const latest = stateRef.current;
        rollingRef.current = false;
        setRolling(false);
        if (!latest || latest.status !== "playing") return;

        const cur = latest.players[latest.turnIndex];
        if (!cur) return;

        const val = Math.floor(Math.random() * 6) + 1;
        setDiceFace(val);

        const players = latest.players.map((p, idx) =>
          idx === latest.turnIndex && val === 6 ? { ...p, sixes: p.sixes + 1 } : p
        );
        const consecutiveSixes = val === 6 ? latest.consecutiveSixes + 1 : 0;

        if (consecutiveSixes >= 3) {
          const msg = pickCommentary("tripleSix");
          const ev: GameEvent = {
            type: "tripleSix",
            text: msg,
            playerSeat: cur.seat,
            ts: Date.now(),
          };
          lastEventTsRef.current = ev.ts;
          triggerCommentary(msg);
          const afterCancel = advanceTurn({
            ...latest,
            players,
            lastDice: val,
            consecutiveSixes: 0,
            lastEvent: ev,
          });
          commitState(afterCancel);
          return;
        }

        let event: GameEvent;
        if (consecutiveSixes === 2) {
          SFX.doubleSix();
          const bannerMsg = `${cur.name}: Do chakke lagatar! 🔥`;
          triggerDoubleSix(bannerMsg);
          event = { type: "doubleSix", text: bannerMsg, playerSeat: cur.seat, ts: Date.now() };
        } else {
          const msg = pickCommentary(val as CommentaryKey);
          triggerCommentary(msg);
          event = { type: "roll", text: msg, playerSeat: cur.seat, ts: Date.now() };
        }
        lastEventTsRef.current = event.ts;

        const legal = getLegalTokens(players[latest.turnIndex], val);
        if (legal.length === 0) {
          const rolledState: GameState = {
            ...latest,
            players,
            lastDice: val,
            consecutiveSixes,
            waitingForMove: false,
            lastEvent: event,
          };
          commitState(rolledState);
          schedule(() => {
            const st = stateRef.current;
            if (!st || st.status !== "playing") return;
            commitState(advanceTurn(st));
          }, 850);
        } else {
          const rolledState: GameState = {
            ...latest,
            players,
            lastDice: val,
            consecutiveSixes,
            waitingForMove: true,
            lastEvent: event,
          };
          commitState(rolledState);

          if (cur.isBot || forceAuto) {
            schedule(() => {
              const st = stateRef.current;
              if (!st || !st.waitingForMove || st.lastDice === null) return;
              const chosen = chooseSmartBotToken(st, st.turnIndex, st.lastDice);
              if (chosen !== -1) handleMoveToken(st.turnIndex, chosen);
            }, 520);
          } else if (legal.length === 1) {
            schedule(() => {
              const st = stateRef.current;
              if (!st || !st.waitingForMove || st.turnIndex !== latest.turnIndex) return;
              handleMoveToken(latest.turnIndex, legal[0]);
            }, 380);
          }
        }
      }, 520);
    },
    [
      commitState,
      handleMoveToken,
      isOnlineGame,
      myPlayerIndex,
      myUid,
      schedule,
      triggerCommentary,
      triggerDoubleSix,
    ]
  );

  // Bot auto-turns
  useEffect(() => {
    if (!gameState || gameState.status !== "playing" || gameState.waitingForMove || rolling) {
      return;
    }
    const cur = gameState.players[gameState.turnIndex];
    if (!cur?.isBot) return;
    if (isOnlineGame && myPlayerIndex !== 0) return;

    const id = schedule(() => {
      handleRollDice();
    }, 680);
    return () => window.clearTimeout(id);
  }, [gameState, rolling, isOnlineGame, myPlayerIndex, schedule, handleRollDice]);

  // Ludo King 15-Second Per-Turn Countdown & Auto-Play on Timeout
  const turnKey = gameState
    ? `${gameState.status}-${gameState.turnIndex}-${gameState.waitingForMove}-${gameState.lastDice ?? "none"}`
    : "idle";

  useEffect(() => {
    setTurnSecondsLeft(TURN_LIMIT_SECONDS);
    if (!gameState || gameState.status !== "playing") return;
    const cur = gameState.players[gameState.turnIndex];
    if (!cur || cur.isBot) return;

    // Only the active player (or local player) runs the auto-action on 0
    const isMyLocalControl = !isOnlineGame || cur.uid === myUid;

    const interval = window.setInterval(() => {
      if (rollingRef.current || animatingRef.current) return;
      setTurnSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          if (isMyLocalControl) {
            const st = stateRef.current;
            if (!st || st.status !== "playing") return 0;
            // Record missed turn strike (3 strikes = smart bot takeover!)
            const updatedPlayers = st.players.map((p, idx) => {
              if (idx !== st.turnIndex) return p;
              const nextMissed = (p.missedTurns ?? 0) + 1;
              return {
                ...p,
                missedTurns: nextMissed,
                isBot: nextMissed >= 3 ? true : p.isBot,
              };
            });
            const withStrike: GameState = { ...st, players: updatedPlayers };
            stateRef.current = withStrike;
            setGameState(withStrike);

            const strikeCount = updatedPlayers[st.turnIndex].missedTurns ?? 1;
            showToast(
              strikeCount >= 3
                ? `🤖 ${cur.name} missed 3 turns — Smart Bot took over!`
                : `⏱ Time's up! Auto-playing ${cur.name}'s turn (${3 - strikeCount} lives left)`
            );

            if (st.waitingForMove && st.lastDice !== null) {
              const chosen = chooseSmartBotToken(withStrike, st.turnIndex, st.lastDice);
              if (chosen !== -1) handleMoveToken(st.turnIndex, chosen);
            } else {
              handleRollDice(true);
            }
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [turnKey, isOnlineGame, myUid, handleMoveToken, handleRollDice, showToast]);

  // Keyboard shortcut: Space to roll
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON") return;
      if (stateRef.current?.status === "playing") {
        e.preventDefault();
        handleRollDice();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleRollDice]);

  // Subscribe to live online room SSE stream
  const attachRoomListener = useCallback(
    (code: string) => {
      roomUnsubRef.current?.();
      roomUnsubRef.current = subscribeRoom(
        code,
        (remoteState) => {
          stateRef.current = remoteState;
          setGameState(remoteState);
          if (remoteState.lastDice) {
            setDiceFace(remoteState.lastDice);
          }

          if (remoteState.lastEvent && remoteState.lastEvent.ts !== lastEventTsRef.current) {
            lastEventTsRef.current = remoteState.lastEvent.ts;
            const ev = remoteState.lastEvent;
            if (ev.type === "doubleSix") {
              SFX.doubleSix();
              triggerDoubleSix(ev.text);
            } else {
              if (ev.type === "capture") SFX.capture();
              else if (ev.type === "home") SFX.home();
              else if (ev.type === "open") SFX.open();
              else if (ev.type === "win") {
                SFX.win();
                launchEmoji("🏆", 8);
              }
              triggerCommentary(ev.text);
            }
          }

          if (remoteState.lastEmoji && remoteState.lastEmoji.ts !== lastEmojiTsRef.current) {
            lastEmojiTsRef.current = remoteState.lastEmoji.ts;
            if (remoteState.lastEmoji.emoji.length > 4) {
              triggerCommentary(remoteState.lastEmoji.emoji);
            } else {
              launchEmoji(remoteState.lastEmoji.emoji, remoteState.lastEmoji.count);
            }
          }
        },
        () => showToast("Lost connection to room.", true)
      );
    },
    [launchEmoji, showToast, triggerCommentary, triggerDoubleSix]
  );

  const handleCreateRoom = async () => {
    setBusy(true);
    try {
      const res = await createOnlineRoom(playerName, playerCity);
      setMyUid(res.uid);
      setRoomCode(res.roomCode);
      setIsOnlineGame(true);
      setMyPlayerIndex(0);
      setGameState(res.state);
      attachRoomListener(res.roomCode);
      showToast(`Room ${res.roomCode} created! 30s waiting window started.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not create room.", true);
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async () => {
    setBusy(true);
    try {
      const res = await joinOnlineRoom(joinCode, playerName, playerCity);
      setMyUid(res.uid);
      setRoomCode(res.roomCode);
      setIsOnlineGame(true);
      setMyPlayerIndex(res.playerIndex);
      setGameState(res.state);
      attachRoomListener(res.roomCode);
      showToast(`Joined room ${res.roomCode}!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not join room.", true);
    } finally {
      setBusy(false);
    }
  };

  const handleCopyInvite = async () => {
    if (!roomCode) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast("Invite link copied! Share it on WhatsApp.");
    } catch {
      showToast(`Share room code: ${roomCode}`);
    }
  };

  const handleStartOnline = async (fillWithBots: boolean) => {
    if (!roomCode || !gameState) return;
    try {
      await startOnlineMatch(roomCode, gameState, fillWithBots);
    } catch {
      showToast("Failed to start online match.", true);
    }
  };

  const handleLeaveToLobby = () => {
    clearAllTimers();
    rollingRef.current = false;
    animatingRef.current = false;
    setRolling(false);
    setActiveHop(null);
    setTileEffect(null);
    setShowExitConfirm(false);
    setShowQuickChat(false);
    roomUnsubRef.current?.();
    roomUnsubRef.current = null;
    setIsOnlineGame(false);
    setRoomCode(null);
    setGameState(null);
    setCommentaryText(null);
    setDoubleSixText(null);
  };

  const handlePlayLocalMode = (
    mode: "bots" | "passAndPlay",
    playerCount: number,
    preferredSeat: number,
    customNames?: string[]
  ) => {
    clearAllTimers();
    rollingRef.current = false;
    animatingRef.current = false;
    setRolling(false);
    setActiveHop(null);
    setTileEffect(null);
    roomUnsubRef.current?.();
    roomUnsubRef.current = null;
    setIsOnlineGame(false);
    setRoomCode(null);
    setMyPlayerIndex(0);
    setDiceFace(1);
    const fresh = createLocalGame({
      mode,
      playerCount,
      hostName: playerName,
      hostCity: playerCity,
      uid: myUid,
      preferredSeat,
      customNames,
    });
    setGameState(fresh);
    stateRef.current = fresh;
  };

  const handleRematch = () => {
    if (!gameState) return;
    clearAllTimers();
    rollingRef.current = false;
    animatingRef.current = false;
    setRolling(false);
    setActiveHop(null);
    setTileEffect(null);
    setDiceFace(1);
    const fresh = resetForRematch(gameState);
    commitState(fresh);
  };

  const handleEmojiOrChat = (payload: string, isChat = false) => {
    const ts = Date.now();
    lastEmojiTsRef.current = ts;
    const senderName =
      gameState?.players[myPlayerIndex]?.name || playerName.trim() || "Player";
    const text = isChat ? `${senderName}: ${payload}` : payload;

    if (isChat) {
      triggerCommentary(text);
      setShowQuickChat(false);
    } else {
      launchEmoji(payload, 2);
    }

    if (isOnlineGame && roomCode) {
      sendOnlineEmoji(roomCode, {
        emoji: text,
        count: isChat ? 1 : 2,
        sender: myUid,
        ts,
      }).catch(() => {});
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  };

  const inGame = gameState && (gameState.status === "playing" || gameState.status === "finished");
  const currentPlayer = inGame ? gameState.players[gameState.turnIndex] : null;
  const canControlCurrentTurn = Boolean(
    inGame &&
      gameState.status === "playing" &&
      currentPlayer &&
      !currentPlayer.isBot &&
      (!isOnlineGame || currentPlayer.uid === myUid)
  );
  const canRoll = Boolean(canControlCurrentTurn && !gameState?.waitingForMove && !rolling);

  let rollLabel = "Tap Roll or press Space";
  if (rolling) {
    rollLabel = "Rolling the dice...";
  } else if (gameState?.waitingForMove && gameState.lastDice) {
    rollLabel = `Rolled ${gameState.lastDice} — Tap a glowing goli to move!`;
  } else if (currentPlayer?.isBot) {
    rollLabel = `${currentPlayer.name} is thinking...`;
  } else if (isOnlineGame && currentPlayer && currentPlayer.uid !== myUid) {
    rollLabel = `Waiting for ${currentPlayer.name}...`;
  } else if (currentPlayer) {
    rollLabel = "Your turn — Tap Roll or press Space!";
  }

  const activeAccentColor = currentPlayer ? SEAT_COLORS[currentPlayer.seat] : SEAT_COLORS[0];
  const playerBySeat = (seat: number) => gameState?.players.find((p) => p.seat === seat);

  const standings = useMemo(
    () => (gameState?.status === "finished" ? getRankedStandings(gameState.players) : []),
    [gameState]
  );
  const winner =
    gameState?.status === "finished"
      ? gameState.players.find(
          (p) => p.seat === gameState.winnerSeat || p.tokens.every((t) => t >= HOME_STEP)
        )
      : null;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-dot" />
          <h1>Ludo Chaos</h1>
        </div>
        <div className="topbar-actions">
          {isOnlineGame && roomCode && (
            <button
              type="button"
              className="pill pill-room"
              onClick={handleCopyInvite}
              title="Copy room invite link"
            >
              🔗 {roomCode}
            </button>
          )}
          <span className={`pill ${onlineConnected ? "pill-live" : "pill-local"}`}>
            {onlineConnected ? "🟢 Live Online" : "🟡 Local Mode"}
          </span>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setShowRulesModal(true)}
            title="Ludo Rules"
            aria-label="Ludo Rules"
          >
            ?
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={toggleMute}
            title={muted ? "Unmute Sound" : "Mute Sound"}
            aria-label={muted ? "Unmute Sound" : "Mute Sound"}
          >
            {muted ? "🔇" : "🔊"}
          </button>
          {inGame && (
            <button
              type="button"
              className="icon-btn"
              onClick={() =>
                gameState.status === "playing"
                  ? setShowExitConfirm(true)
                  : handleLeaveToLobby()
              }
              title="Back to Lobby"
              aria-label="Back to Lobby"
            >
              🏠
            </button>
          )}
        </div>
      </header>

      {!inGame ? (
        <Lobby
          playerName={playerName}
          playerCity={playerCity}
          joinCode={joinCode}
          isOnlineConnected={onlineConnected}
          waitingRoomCode={isOnlineGame ? roomCode : null}
          waitingState={gameState}
          isHost={myPlayerIndex === 0}
          busy={busy}
          onNameChange={setPlayerName}
          onCityChange={setPlayerCity}
          onJoinCodeChange={setJoinCode}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onCopyInvite={handleCopyInvite}
          onStartOnline={handleStartOnline}
          onLeaveWaitingRoom={handleLeaveToLobby}
          onPlayBots={(count, seat) => handlePlayLocalMode("bots", count, seat)}
          onPlayLocal={(count, seat, names) =>
            handlePlayLocalMode("passAndPlay", count, seat, names)
          }
        />
      ) : (
        <main className="game-screen">
          <div className="player-dock-row">
            <PlayerDock
              seat={0}
              player={playerBySeat(0)}
              isActive={currentPlayer?.seat === 0}
              turnSecondsLeft={turnSecondsLeft}
              maxTurnSeconds={TURN_LIMIT_SECONDS}
            />
            <PlayerDock
              seat={1}
              player={playerBySeat(1)}
              isActive={currentPlayer?.seat === 1}
              turnSecondsLeft={turnSecondsLeft}
              maxTurnSeconds={TURN_LIMIT_SECONDS}
            />
          </div>

          <LudoBoard
            state={gameState}
            canControlCurrentTurn={canControlCurrentTurn}
            activeHop={activeHop}
            tileEffect={tileEffect}
            onMoveToken={handleMoveToken}
          />

          <div className="player-dock-row">
            <PlayerDock
              seat={3}
              player={playerBySeat(3)}
              isActive={currentPlayer?.seat === 3}
              turnSecondsLeft={turnSecondsLeft}
              maxTurnSeconds={TURN_LIMIT_SECONDS}
            />
            <PlayerDock
              seat={2}
              player={playerBySeat(2)}
              isActive={currentPlayer?.seat === 2}
              turnSecondsLeft={turnSecondsLeft}
              maxTurnSeconds={TURN_LIMIT_SECONDS}
            />
          </div>

          <DiceCube
            value={diceFace}
            rolling={rolling}
            accentColor={activeAccentColor}
            canRoll={canRoll}
            turnName={
              currentPlayer
                ? `${currentPlayer.name}${currentPlayer.isBot ? " 🤖" : ""}`
                : "Turn"
            }
            statusLabel={rollLabel}
            commentaryText={commentaryText}
            onRoll={() => handleRollDice()}
          />

          {showQuickChat && (
            <div className="quick-chat-drawer" role="region" aria-label="Quick Chat">
              {QUICK_CHATS.map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  className="chat-chip"
                  onClick={() => handleEmojiOrChat(phrase, true)}
                >
                  {phrase}
                </button>
              ))}
            </div>
          )}

          <div className="emoji-bar" role="toolbar" aria-label="Reactions and Quick Chat">
            <button
              type="button"
              className={`chat-toggle-btn ${showQuickChat ? "active" : ""}`}
              onClick={() => setShowQuickChat((v) => !v)}
              aria-label="Toggle Quick Chat"
            >
              💬 Chat
            </button>
            {EMOJI_CHOICES.map((emoji) => (
              <button
                key={emoji}
                type="button"
                className="emoji-btn"
                onClick={() => handleEmojiOrChat(emoji, false)}
                aria-label={`Send ${emoji}`}
              >
                {emoji}
              </button>
            ))}
          </div>
        </main>
      )}

      {doubleSixText && (
        <div className="double-banner" role="alert">
          <div className="banner-title">🎉 DOUBLE CHAKKA! (6, 6)</div>
          <div className="banner-sub">{doubleSixText}</div>
          <button
            type="button"
            className="btn btn-gold btn-small"
            onClick={() => launchEmoji("🎉", 8)}
          >
            Blast Confetti 🚀
          </button>
        </div>
      )}

      {/* Ludo King Podium Leaderboard Victory Modal */}
      {winner && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Match Victory">
          <div className="modal-card">
            <h2>🏆 Match Complete!</h2>
            <p className="winner-name">
              {winner.name} ({winner.city}) Wins!
            </p>
            <div className="podium-list">
              {standings.map(({ player, rank, homeCount }) => (
                <div
                  key={player.id}
                  className={`podium-row ${rank === 1 ? "podium-first" : ""}`}
                >
                  <span className="podium-medal">{RANK_MEDALS[rank - 1] ?? `${rank}.`}</span>
                  <span
                    className="podium-dot"
                    style={{ background: SEAT_COLORS[player.seat] }}
                  />
                  <span className="podium-player">
                    {player.name}
                    {player.isBot ? " 🤖" : ""}
                  </span>
                  <span className="podium-meta">
                    🏠{homeCount}/4 · 💀{player.captures} · 🎲{player.sixes}
                  </span>
                </div>
              ))}
            </div>
            <div className="modal-actions">
              <button type="button" className="btn btn-gold" onClick={handleRematch}>
                Play Again
              </button>
              <button type="button" className="btn btn-outline" onClick={handleLeaveToLobby}>
                Lobby
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rules Modal */}
      {showRulesModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Ludo King Rules"
          onClick={() => setShowRulesModal(false)}
        >
          <div className="modal-card rules-card" onClick={(e) => e.stopPropagation()}>
            <h2>♛ Classic Ludo Rules</h2>
            <ul className="rules-list">
              <li>🎲 Roll a <strong>6</strong> to open a token from your yard onto your start tile.</li>
              <li>🔥 Rolling a <strong>6</strong>, <strong>capturing</strong> an opponent, or reaching <strong>Home</strong> grants a bonus roll.</li>
              <li>⚠️ Three consecutive <strong>6s</strong> cancel your turn.</li>
              <li>★ Colored start tiles &amp; <strong>★ star squares</strong> are safe zones (no captures).</li>
              <li>⏱ Each turn has a <strong>15-second timer</strong> — 3 missed turns hand control to Smart AI.</li>
              <li>🏆 First player to bring all <strong>4 tokens</strong> into the center crown wins!</li>
            </ul>
            <button
              type="button"
              className="btn btn-gold"
              style={{ width: "100%" }}
              onClick={() => setShowRulesModal(false)}
            >
              Got It!
            </button>
          </div>
        </div>
      )}

      {/* Confirm Exit Match Modal */}
      {showExitConfirm && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Leave Match Confirmation"
          onClick={() => setShowExitConfirm(false)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h2>Leave Match?</h2>
            <p className="confirm-sub">Your current board progress will be lost.</p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleLeaveToLobby}
              >
                Yes, Leave
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setShowExitConfirm(false)}
              >
                Keep Playing
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="emoji-layer" aria-hidden="true">
        {floatingEmojis.map((item) => (
          <div
            key={item.id}
            className="floating-emoji"
            style={{ left: `${item.left}%` }}
          >
            {item.emoji}
          </div>
        ))}
      </div>

      {toast && (
        <div className={`toast ${toast.isError ? "toast-error" : ""}`} role="status">
          {toast.text}
        </div>
      )}
    </div>
  );
}
