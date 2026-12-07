import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { databaseConfigFrom, openDatabase } from "./database.ts";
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

  it("keeps pairs and games after the database is closed and opened again, like a restart", async () => {
    folder = mkdtempSync(join(tmpdir(), "tonight-"));
    const url = `file:${join(folder, "tonight.db")}`;

    const before = await openDatabase({ url });
    await createSqlitePairStore(before).savePair(PAIR);
    await createSqliteGameStore(before).saveGame({
      id: "game-1",
      pairId: "pair-1",
      createdAt: NOW,
      game: newGame(["q1"]),
    });
    before.close();

    const after = await openDatabase({ url });

    expect(await createSqlitePairStore(after).findPairByPlayerToken("token-b")).toEqual(PAIR);
    expect((await createSqliteGameStore(after).findActiveGame("pair-1"))?.id).toBe("game-1");
    after.close();
  });

  it("refuses a game for a pair that does not exist", async () => {
    const database = await openDatabase({ url: ":memory:" });

    await expect(
      createSqliteGameStore(database).saveGame({
        id: "game-1",
        pairId: "no-such-pair",
        createdAt: NOW,
        game: newGame(["q1"]),
      }),
    ).rejects.toThrow();
  });
});

describe("databaseConfigFrom", () => {
  it("uses the local file when no database is set, so dev needs no setup", () => {
    expect(databaseConfigFrom({}, "/repo/server/data/tonight.db")).toEqual({
      url: "file:/repo/server/data/tonight.db",
    });
  });

  it("uses the hosted database and its token when both are set", () => {
    const env = { DATABASE_URL: "libsql://tonight.turso.io", DATABASE_AUTH_TOKEN: "secret" };

    expect(databaseConfigFrom(env, "/unused.db")).toEqual({
      url: "libsql://tonight.turso.io",
      authToken: "secret",
    });
  });

  it("refuses a hosted database without a token, instead of failing on the first query", () => {
    expect(() => databaseConfigFrom({ DATABASE_URL: "libsql://tonight.turso.io" }, "/unused.db")).toThrow(
      "DATABASE_AUTH_TOKEN",
    );
  });
});
