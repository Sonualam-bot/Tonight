import type { DatabaseSync } from "node:sqlite";
import { isGameActive, type Game } from "./game.ts";
import type { GameRecord, GameStore } from "./game-store.ts";

/** One row of the `games` table, as SQLite returns it. */
type GameRow = {
  id: string;
  pair_id: string;
  created_at: string;
  active: number;
  game: string;
};

/**
 * Creates a game store backed by SQLite. Games survive a server restart, so a couple can
 * reload mid-round, even after a deploy, and land on the same question.
 *
 * The game is stored as JSON, exactly as the state machine returns it. `active` is copied out
 * into its own column only because we search by it; it is always derived from the game, so
 * the two cannot disagree.
 *
 * @param database - An open database from `openDatabase`.
 * @returns A GameStore that passes the same contract tests as the in-memory one.
 */
export function createSqliteGameStore(database: DatabaseSync): GameStore {
  // A second active game for a pair breaks the unique index `one_active_game_per_pair`,
  // so `run` throws, just as the in-memory store does. pair_id and created_at never change.
  const upsert = database.prepare(`
    INSERT INTO games (id, pair_id, created_at, active, game)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (id) DO UPDATE SET
      active = excluded.active,
      game   = excluded.game
  `);
  const activeOfPair = database.prepare("SELECT * FROM games WHERE pair_id = ? AND active = 1");
  // rowid breaks ties between games created in the same millisecond: insertion order.
  const allOfPair = database.prepare(
    "SELECT * FROM games WHERE pair_id = ? ORDER BY created_at, rowid",
  );

  return {
    saveGame(record) {
      upsert.run(
        record.id,
        record.pairId,
        record.createdAt.toISOString(),
        isGameActive(record.game) ? 1 : 0,
        JSON.stringify(record.game),
      );
    },

    findActiveGame(pairId) {
      const row = activeOfPair.get(pairId) as GameRow | undefined;
      return row === undefined ? undefined : recordOf(row);
    },

    findGamesByPair(pairId) {
      return (allOfPair.all(pairId) as GameRow[]).map(recordOf);
    },
  };
}

/** Turns a row back into a GameRecord. The JSON was written by `saveGame`, so it is a Game. */
function recordOf(row: GameRow): GameRecord {
  return {
    id: row.id,
    pairId: row.pair_id,
    createdAt: new Date(row.created_at),
    game: JSON.parse(row.game) as Game,
  };
}
