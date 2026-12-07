import type { Client, Row } from "@libsql/client";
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
 * A second active game for a pair breaks the unique index `one_active_game_per_pair`, so the
 * query is refused, just as the in-memory store refuses it. pair_id and created_at never change.
 */
const UPSERT = `
  INSERT INTO games (id, pair_id, created_at, active, game)
  VALUES (?, ?, ?, ?, ?)
  ON CONFLICT (id) DO UPDATE SET
    active = excluded.active,
    game   = excluded.game
`;

/**
 * Creates a game store backed by SQLite: a local file, or Turso when hosted. Games survive a
 * server restart, so a couple can reload mid-round, even after a deploy, and land on the same
 * question.
 *
 * The game is stored as JSON, exactly as the state machine returns it. `active` is copied out
 * into its own column only because we search by it; it is always derived from the game, so
 * the two cannot disagree.
 *
 * @param database - A connected client from `openDatabase`.
 * @returns A GameStore that passes the same contract tests as the in-memory one.
 */
export function createSqliteGameStore(database: Client): GameStore {
  return {
    async saveGame(record) {
      await database.execute({
        sql: UPSERT,
        args: [
          record.id,
          record.pairId,
          record.createdAt.toISOString(),
          isGameActive(record.game) ? 1 : 0,
          JSON.stringify(record.game),
        ],
      });
    },

    async findActiveGame(pairId) {
      const result = await database.execute({
        sql: "SELECT * FROM games WHERE pair_id = ? AND active = 1",
        args: [pairId],
      });
      const row = result.rows[0];
      return row === undefined ? undefined : recordOf(row);
    },

    async findGamesByPair(pairId) {
      // rowid breaks ties between games created in the same millisecond: insertion order.
      const result = await database.execute({
        sql: "SELECT * FROM games WHERE pair_id = ? ORDER BY created_at, rowid",
        args: [pairId],
      });
      return result.rows.map(recordOf);
    },
  };
}

/** Turns a row back into a GameRecord. The JSON was written by `saveGame`, so it is a Game. */
function recordOf(row: Row): GameRecord {
  // The schema guarantees these columns and types; the client only knows "some SQL value".
  const game = row as unknown as GameRow;
  return {
    id: game.id,
    pairId: game.pair_id,
    createdAt: new Date(game.created_at),
    game: JSON.parse(game.game) as Game,
  };
}
