import type { Client, Row } from "@libsql/client";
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
 * An upsert, not INSERT OR REPLACE: REPLACE deletes the old row and inserts a new one,
 * which a game pointing at this pair (a foreign key) would not allow.
 */
const UPSERT = `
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
`;

/**
 * Creates a pair store backed by SQLite: a local file, or Turso when hosted. Pairs survive a
 * server restart and a redeploy.
 *
 * The `?` values in every query are sent separately from the SQL, never pasted into it, so a
 * typed invite code cannot inject SQL.
 *
 * @param database - A connected client from `openDatabase`.
 * @returns A PairStore that passes the same contract tests as the in-memory one.
 */
export function createSqlitePairStore(database: Client): PairStore {
  return {
    async savePair(pair) {
      await database.execute({
        sql: UPSERT,
        args: [
          pair.id,
          pair.inviteCode,
          pair.inviteCodeExpiresAt.toISOString(),
          pair.status,
          pair.playerAToken,
          pair.playerBToken,
          pair.createdAt.toISOString(),
          pair.endedAt?.toISOString() ?? null,
        ],
      });
    },

    async findPairByInviteCode(code) {
      const result = await database.execute({
        sql: "SELECT * FROM pairs WHERE invite_code = ?",
        args: [code],
      });
      return pairOf(result.rows[0]);
    },

    async findPairByPlayerToken(token) {
      const result = await database.execute({
        sql: "SELECT * FROM pairs WHERE player_a_token = ? OR player_b_token = ?",
        args: [token, token],
      });
      return pairOf(result.rows[0]);
    },
  };
}

/** Turns a row back into a Pair: snake_case to camelCase, ISO text back to Dates. */
function pairOf(row: Row | undefined): Pair | undefined {
  if (row === undefined) return undefined;
  // The schema guarantees these columns and types; the client only knows "some SQL value".
  const pair = row as unknown as PairRow;
  return {
    id: pair.id,
    inviteCode: pair.invite_code,
    inviteCodeExpiresAt: new Date(pair.invite_code_expires_at),
    status: pair.status,
    playerAToken: pair.player_a_token,
    playerBToken: pair.player_b_token,
    createdAt: new Date(pair.created_at),
    endedAt: pair.ended_at === null ? null : new Date(pair.ended_at),
  };
}
