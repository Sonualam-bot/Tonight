/**
 * Checks a database before trusting it with real data: it connects, creates the tables, and
 * proves the foreign key is enforced by trying to save a game for a pair that does not exist.
 *
 * Run it with the same settings the server will use:
 *   node --env-file=.env scripts/check-database.ts
 * where `.env` holds DATABASE_URL and DATABASE_AUTH_TOKEN. It changes nothing it keeps:
 * the bad game is refused, or deleted again if the database wrongly accepts it.
 */
import { databaseConfigFrom, openDatabase } from "../src/database.ts";

const config = databaseConfigFrom(process.env, "data/check.db");
// The URL is safe to print; the token is kept separately and never printed.
console.log(`database: ${config.url}`);

const database = await openDatabase(config);
console.log("connected, and the tables exist");

const tables = await database.execute(
  "SELECT name FROM sqlite_master WHERE type IN ('table', 'index') AND name NOT LIKE 'sqlite_%' ORDER BY name",
);
console.log(`tables and indexes: ${tables.rows.map((row) => row.name).join(", ")}`);

try {
  await database.execute({
    sql: "INSERT INTO games (id, pair_id, created_at, active, game) VALUES (?, ?, ?, 0, '{}')",
    args: ["check-database", "no-such-pair", new Date().toISOString()],
  });
  // Accepted: foreign keys are NOT enforced here. Remove the bad row and say so.
  await database.execute({ sql: "DELETE FROM games WHERE id = ?", args: ["check-database"] });
  console.log("FAIL: a game for a missing pair was accepted, so foreign keys are not enforced");
  process.exitCode = 1;
} catch (error) {
  const code = (error as { code?: string }).code;
  console.log(`foreign keys enforced: the bad game was refused (${code ?? "error"})`);
}

database.close();
