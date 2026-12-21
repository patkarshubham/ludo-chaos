import test from "node:test";
import assert from "node:assert/strict";
import {
  HOME_STEP,
  SAFE_GLOBAL,
  advanceTurn,
  applyMove,
  chooseSmartBotToken,
  createLocalGame,
  getGlobalIndex,
  getLegalTokens,
  getRankedStandings,
  getSeatsForCount,
  getTokenCoord,
  normalizeGameState,
  resetForRematch,
} from "./game-engine.ts";

test("HOME_STEP is 56 and home column has 5 visible tiles (steps 51..55)", () => {
  assert.equal(HOME_STEP, 56);
  // Seat 0 home column is [7,1]..[7,5], never hidden under center 3x3 ([7,6])
  assert.deepEqual(getTokenCoord(0, 51, 0), [7, 1]);
  assert.deepEqual(getTokenCoord(0, 55, 0), [7, 5]);
  assert.deepEqual(getTokenCoord(0, 56, 0), [7, 7]);
});

test("only a 6 opens tokens from the yard", () => {
  const game = createLocalGame({
    mode: "bots",
    playerCount: 4,
    hostName: "Shubham",
    hostCity: "Bengaluru",
    uid: "u1",
  });
  assert.deepEqual(getLegalTokens(game.players[0], 5), []);
  assert.deepEqual(getLegalTokens(game.players[0], 6), [0, 1, 2, 3]);
});

test("opening a token on 6 places it at step 0 and grants a bonus turn", () => {
  const game = createLocalGame({
    mode: "passAndPlay",
    playerCount: 2,
    hostName: "A",
    hostCity: "BLR",
    uid: "u1",
  });
  game.lastDice = 6;
  game.waitingForMove = true;
  game.consecutiveSixes = 1;

  const { nextState, outcome } = applyMove(game, 0, 0);
  assert.equal(outcome.opened, true);
  assert.equal(outcome.bonusTurn, true);
  assert.equal(nextState.players[0].tokens[0], 0);
  assert.equal(nextState.turnIndex, 0);
  assert.equal(nextState.waitingForMove, false);
  assert.equal(nextState.lastDice, null);
});

test("capturing an opponent on a non-safe tile sends them back to yard and grants bonus turn", () => {
  const game = createLocalGame({
    mode: "passAndPlay",
    playerCount: 2,
    hostName: "A",
    hostCity: "BLR",
    uid: "u1",
  });
  // 2 players sit at seat 0 and seat 2 (start index 0 and 26)
  // Seat 2 at step 1 => global index 27 (not safe)
  // Seat 0 at step 23 => global index 23; rolling 4 lands on 27
  game.players[0].tokens[0] = 23;
  game.players[1].tokens[0] = 1;
  game.lastDice = 4;
  game.waitingForMove = true;

  const { nextState, outcome } = applyMove(game, 0, 0);
  assert.equal(outcome.captured, true);
  assert.equal(outcome.bonusTurn, true);
  assert.equal(nextState.players[1].tokens[0], -1);
  assert.equal(nextState.players[0].captures, 1);
  assert.equal(nextState.turnIndex, 0);
});

test("opponent on a safe tile cannot be captured", () => {
  const game = createLocalGame({
    mode: "passAndPlay",
    playerCount: 2,
    hostName: "A",
    hostCity: "BLR",
    uid: "u1",
  });
  // Seat 2 at step 0 => global index 26 (SAFE)
  assert.equal(SAFE_GLOBAL.has(26), true);
  game.players[0].tokens[0] = 22;
  game.players[1].tokens[0] = 0;
  game.lastDice = 4;
  game.waitingForMove = true;

  const { nextState, outcome } = applyMove(game, 0, 0);
  assert.equal(outcome.captured, false);
  assert.equal(nextState.players[1].tokens[0], 0);
  assert.equal(nextState.turnIndex, 1);
});

test("exact roll required to reach HOME_STEP and finishing all 4 wins the game", () => {
  const game = createLocalGame({
    mode: "passAndPlay",
    playerCount: 2,
    hostName: "Winner",
    hostCity: "BLR",
    uid: "u1",
  });
  game.players[0].tokens = [56, 56, 56, 53];
  assert.deepEqual(getLegalTokens(game.players[0], 4), []);
  assert.deepEqual(getLegalTokens(game.players[0], 3), [3]);

  game.lastDice = 3;
  game.waitingForMove = true;
  const { nextState, outcome } = applyMove(game, 0, 3);
  assert.equal(outcome.reachedHome, true);
  assert.equal(outcome.won, true);
  assert.equal(nextState.status, "finished");
  assert.equal(nextState.winnerSeat, 0);
});

test("smart bot prioritizes capture over ordinary advance", () => {
  const game = createLocalGame({
    mode: "bots",
    playerCount: 2,
    hostName: "Human",
    hostCity: "BLR",
    uid: "u1",
  });
  // Bot is index 1 (seat 2, start 26)
  // Human is index 0 (seat 0, start 0), token at step 30 => global 30
  // Bot token 0 at step 10 => global 36 (no capture)
  // Bot token 1 at step 1 => global 27, +3 => global 30 (CAPTURES human!)
  game.players[0].tokens[0] = 30;
  game.players[1].tokens[0] = 10;
  game.players[1].tokens[1] = 1;
  assert.equal(getGlobalIndex(2, 4), 30);

  const chosen = chooseSmartBotToken(game, 1, 3);
  assert.equal(chosen, 1);
});

test("advanceTurn resets consecutiveSixes and waitingForMove", () => {
  const game = createLocalGame({
    mode: "bots",
    playerCount: 3,
    hostName: "A",
    hostCity: "B",
    uid: "u1",
  });
  game.consecutiveSixes = 2;
  game.waitingForMove = true;
  game.lastDice = 6;
  const next = advanceTurn(game);
  assert.equal(next.turnIndex, 1);
  assert.equal(next.consecutiveSixes, 0);
  assert.equal(next.waitingForMove, false);
  assert.equal(next.lastDice, null);
});

test("normalizeGameState handles Firebase object-ified players/tokens and rematch resets cleanly", () => {
  const raw = {
    status: "playing",
    turnIndex: 1,
    waitingExpiresAt: 1700000030000,
    players: {
      0: { id: "p0", seat: 0, name: "Host", city: "BLR", tokens: { 0: 12, 1: -1, 2: -1, 3: -1 }, sixes: 3, captures: 1 },
      1: { id: "p2", seat: 2, name: "Guest", city: "DEL", tokens: [-1, -1, -1, -1] },
    },
  };
  const normalized = normalizeGameState(raw);
  assert.ok(normalized);
  assert.equal(normalized.waitingExpiresAt, 1700000030000);
  assert.equal(normalized.players.length, 2);
  assert.deepEqual(normalized.players[0].tokens, [12, -1, -1, -1]);

  const rematch = resetForRematch(normalized);
  assert.equal(rematch.turnIndex, 0);
  assert.deepEqual(rematch.players[0].tokens, [-1, -1, -1, -1]);
  assert.equal(rematch.players[0].sixes, 0);
  assert.equal(rematch.players[0].captures, 0);
});

test("preferredSeat places 2P opponents on opposite corners and getRankedStandings sorts properly", () => {
  assert.deepEqual(getSeatsForCount(2, 1), [1, 3]);
  assert.deepEqual(getSeatsForCount(2, 3), [3, 1]);

  const game = createLocalGame({
    mode: "bots",
    playerCount: 4,
    hostName: "Shubham",
    hostCity: "BLR",
    uid: "u1",
    preferredSeat: 1,
  });
  assert.equal(game.players[0].seat, 1);
  game.players[2].tokens = [56, 56, 56, 56];
  game.players[0].tokens = [56, 40, -1, -1];
  const rankings = getRankedStandings(game.players);
  assert.equal(rankings[0].player.id, game.players[2].id);
  assert.equal(rankings[0].rank, 1);
  assert.equal(rankings[1].player.id, game.players[0].id);
  assert.equal(rankings[1].rank, 2);
});
