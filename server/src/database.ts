import { createClient, type Client } from "@libsql/client";

/**
 * The tables. `IF NOT EXISTS` makes this safe to run on every start: a new database gets the
 * tables, an existing one is left alone. `STRICT` makes SQLite refuse a value of the wrong
 * type instead of quietly storing it. Dates are ISO 8601 text, which sorts in time order.
 */
const SCHEMA = `
  CREATE TABLE IF NOT EXISTS pairs (
    id                     TEXT PRIMARY KEY,
    invite_code            TEXT NOT NULL UNIQUE,
    invite_code_expires_at TEXT NOT NULL,
    status                 TEXT NOT NULL CHECK (status IN ('waiting_for_partner', 'paired', 'ended')),
    player_a_token         TEXT NOT NULL UNIQUE,
    player_b_token         TEXT UNIQUE,
    created_at             TEXT NOT NULL,
    ended_at               TEXT
  ) STRICT;

  -- Columns for what we search by; the game itself is JSON, because its shape changes per phase.
  CREATE TABLE IF NOT EXISTS games (
    id         TEXT PRIMARY KEY,
    pair_id    TEXT NOT NULL REFERENCES pairs (id),
    created_at TEXT NOT NULL,
    active     INTEGER NOT NULL CHECK (active IN (0, 1)),
    game       TEXT NOT NULL
  ) STRICT;

  -- At most one active game per pair, enforced by the database too, not only by our code.
  CREATE UNIQUE INDEX IF NOT EXISTS one_active_game_per_pair ON games (pair_id) WHERE active = 1;

  -- Makes "this pair's games, oldest first" a lookup instead of a scan of every game.
  CREATE INDEX IF NOT EXISTS games_by_pair ON games (pair_id, created_at);
`;

/** Where the database is, and the password for it when it is hosted. */
export type DatabaseConfig = {
  /** `:memory:` (tests), `file:<path>` (local) or `libsql://<name>.turso.io` (hosted). */
  url: string;
  /** Required by Turso; a local file has none. */
  authToken?: string;
};

/**
 * Reads the database settings from the environment.
 * Nothing set: a local file, so `npm run dev` works with no setup.
 * On the host: `DATABASE_URL` and `DATABASE_AUTH_TOKEN` point at Turso.
 *
 * @param env - The environment variables (`process.env`), passed in so tests can supply their own.
 * @param localPath - The file to use when `DATABASE_URL` is not set.
 * @returns Where to connect.
 * @throws If a hosted URL comes without a token: better to stop at start-up than on the first query.
 */
export function databaseConfigFrom(
  env: Record<string, string | undefined>,
  localPath: string,
): DatabaseConfig {
  const url = env.DATABASE_URL;
  if (url === undefined) return { url: `file:${localPath}` };

  const authToken = env.DATABASE_AUTH_TOKEN;
  if (url.startsWith("libsql://") && authToken === undefined) {
    throw new Error("DATABASE_URL points at a hosted database, so DATABASE_AUTH_TOKEN must be set");
  }
  return authToken === undefined ? { url } : { url, authToken };
}

/**
 * Connects to the database and makes sure the tables exist.
 *
 * @param config - Where the database is; see `databaseConfigFrom`.
 * @returns The connected client. Every query on it returns a Promise, because a hosted
 *   database answers over the network.
 */
export async function openDatabase(config: DatabaseConfig): Promise<Client> {
  const database = createClient(config);
  // Off by default in SQLite, and set per connection: without it REFERENCES is only decoration.
  await database.execute("PRAGMA foreign_keys = ON");
  // Write-ahead logging, for a local file only: readers do not wait for writers, and a crash
  // cannot corrupt the file. Turso manages its own storage, and RAM has no file to log.
  if (config.url.startsWith("file:")) await database.execute("PRAGMA journal_mode = WAL");
  await database.executeMultiple(SCHEMA);
  return database;
}
