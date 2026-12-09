import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

export function createDatabase(
  databasePath = process.env.DATABASE_PATH ?? "./data/bank.db",
): DatabaseSync {
  if (databasePath !== ":memory:") {
    const absolutePath = resolve(databasePath);
    mkdirSync(dirname(absolutePath), { recursive: true });
    databasePath = absolutePath;
  }

  const database = new DatabaseSync(databasePath);
  database.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      owner_name TEXT NOT NULL,
      balance_cents INTEGER NOT NULL DEFAULT 0
        CHECK (balance_cents >= 0 AND balance_cents <= 9007199254740991),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL CHECK (type IN ('deposit', 'withdrawal', 'transfer')),
      from_account_id TEXT REFERENCES accounts(id),
      to_account_id TEXT REFERENCES accounts(id),
      amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS transactions_from_account
      ON transactions(from_account_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS transactions_to_account
      ON transactions(to_account_id, created_at DESC);
  `);

  return database;
}
