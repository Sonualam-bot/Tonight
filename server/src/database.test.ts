import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { openDatabase } from "./database.ts";
import { newGame } from "./game/game.ts";
import { createSqliteGameStore } from "./game/sqlite-game-store.ts";
import type { Pair } from "./pair.ts";
import { createSqlitePairStore } from "./sqlite-pair-store.ts";

const NOW = new Date("2026-12-05T21:00:00.000Z");

const PAIR: Pair = {
  id: "pair-1",
  inviteCode: "K7MQ2X",
  inviteCodeExpiresAt: NOW,
  status: "paired",
  playerAToken: "token-a",
  playerBToken: "token-b",
  createdAt: NOW,
  endedAt: null,
};

describe("openDatabase", () => {
  let folder: string | undefined;

  afterEach(() => {
    if (folder !== undefined) rmSync(folder, { recursive: true, force: true });
  });

  it("keeps pairs and games after the database is closed and opened again, like a restart", () => {
    folder = mkdtempSync(join(tmpdir(), "tonight-"));
    const path = join(folder, "tonight.db");

    const before = openDatabase(path);
    createSqlitePairStore(before).savePair(PAIR);
    createSqliteGameStore(before).saveGame({ id: "game-1", pairId: "pair-1", createdAt: NOW, game: newGame(["q1"]) });
    before.close();

    const after = openDatabase(path);

    expect(createSqlitePairStore(after).findPairByPlayerToken("token-b")).toEqual(PAIR);
    expect(createSqliteGameStore(after).findActiveGame("pair-1")?.id).toBe("game-1");
    after.close();
  });

  it("refuses a game for a pair that does not exist", () => {
    const database = openDatabase(":memory:");

    expect(() =>
      createSqliteGameStore(database).saveGame({
        id: "game-1",
        pairId: "no-such-pair",
        createdAt: NOW,
        game: newGame(["q1"]),
      }),
    ).toThrow();
  });
});
