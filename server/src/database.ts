import { DatabaseSync } from "node:sqlite";

/**
 * The tables. `IF NOT EXISTS` makes this safe to run on every start: a new file gets the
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

/**
 * Opens (or creates) the database and makes sure the tables exist.
 *
 * @param path - A file path, or ":memory:" for a private in-RAM database (used by tests).
 * @returns The open database. Synchronous on purpose: see the stores for why.
 */
export function openDatabase(path: string): DatabaseSync {
  const database = new DatabaseSync(path);
  // Off by default in SQLite, and set per connection: without it REFERENCES is only decoration.
  database.exec("PRAGMA foreign_keys = ON");
  // Write-ahead logging: readers do not wait for writers, and a crash cannot corrupt the file.
  if (path !== ":memory:") database.exec("PRAGMA journal_mode = WAL");
  database.exec(SCHEMA);
  return database;
}
