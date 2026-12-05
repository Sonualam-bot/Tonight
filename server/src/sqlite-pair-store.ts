import type { DatabaseSync } from "node:sqlite";
import type { PairStatus } from "@tonight/shared";
import type { Pair } from "./pair.ts";
import type { PairStore } from "./pair-store.ts";

/** One row of the `pairs` table, as SQLite returns it. */
type PairRow = {
  id: string;
  invite_code: string;
  invite_code_expires_at: string;
  status: PairStatus;
  player_a_token: string;
  player_b_token: string | null;
  created_at: string;
  ended_at: string | null;
};

/**
 * Creates a pair store backed by SQLite. Pairs survive a server restart.
 *
 * Every call is synchronous, like the in-memory store, so callers did not change. It also
 * keeps a guarantee the game relies on: Node finishes one message before starting the next,
 * so a find-then-save can never interleave with another player's.
 *
 * @param database - An open database from `openDatabase`.
 * @returns A PairStore that passes the same contract tests as the in-memory one.
 */
export function createSqlitePairStore(database: DatabaseSync): PairStore {
  // Prepared once and reused: SQLite parses each statement a single time. The `?` values are
  // bound separately, never pasted into the SQL, so a typed invite code cannot inject SQL.
  //
  // An upsert, not INSERT OR REPLACE: REPLACE deletes the old row and inserts a new one,
  // which a game pointing at this pair (a foreign key) would not allow.
  const upsert = database.prepare(`
    INSERT INTO pairs (id, invite_code, invite_code_expires_at, status,
                       player_a_token, player_b_token, created_at, ended_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (id) DO UPDATE SET
      invite_code            = excluded.invite_code,
      invite_code_expires_at = excluded.invite_code_expires_at,
      status                 = excluded.status,
      player_a_token         = excluded.player_a_token,
      player_b_token         = excluded.player_b_token,
      ended_at               = excluded.ended_at
  `);
  const byInviteCode = database.prepare("SELECT * FROM pairs WHERE invite_code = ?");
  const byPlayerToken = database.prepare(
    "SELECT * FROM pairs WHERE player_a_token = ? OR player_b_token = ?",
  );

  return {
    savePair(pair) {
      upsert.run(
        pair.id,
        pair.inviteCode,
        pair.inviteCodeExpiresAt.toISOString(),
        pair.status,
        pair.playerAToken,
        pair.playerBToken,
        pair.createdAt.toISOString(),
        pair.endedAt?.toISOString() ?? null,
      );
    },

    findPairByInviteCode(code) {
      return pairOf(byInviteCode.get(code) as PairRow | undefined);
    },

    findPairByPlayerToken(token) {
      return pairOf(byPlayerToken.get(token, token) as PairRow | undefined);
    },
  };
}

/** Turns a row back into a Pair: snake_case to camelCase, ISO text back to Dates. */
function pairOf(row: PairRow | undefined): Pair | undefined {
  if (row === undefined) return undefined;
  return {
    id: row.id,
    inviteCode: row.invite_code,
    inviteCodeExpiresAt: new Date(row.invite_code_expires_at),
    status: row.status,
    playerAToken: row.player_a_token,
    playerBToken: row.player_b_token,
    createdAt: new Date(row.created_at),
    endedAt: row.ended_at === null ? null : new Date(row.ended_at),
  };
}
