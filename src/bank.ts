import { randomUUID } from "node:crypto";
import type { DatabaseSync, SQLOutputValue } from "node:sqlite";

const MAX_BALANCE_CENTS = Number.MAX_SAFE_INTEGER;

export class BankingError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(
    message: string,
    statusCode: number,
    code: string,
  ) {
    super(message);
    this.name = "BankingError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface Account {
  id: string;
  ownerName: string;
  balanceCents: number;
  createdAt: string;
}

export interface BankTransaction {
  id: string;
  type: "deposit" | "withdrawal" | "transfer";
  fromAccountId: string | null;
  toAccountId: string | null;
  amountCents: number;
  createdAt: string;
}

function readString(value: SQLOutputValue | undefined): string {
  if (typeof value !== "string") {
    throw new Error("Unexpected non-string value in database row");
  }
  return value;
}

function readNumber(value: SQLOutputValue | undefined): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    throw new Error("Unexpected non-integer value in database row");
  }
  return value;
}

function readNullableString(value: SQLOutputValue | undefined): string | null {
  return value === null ? null : readString(value);
}

function mapAccount(row: Record<string, SQLOutputValue>): Account {
  return {
    id: readString(row.id),
    ownerName: readString(row.owner_name),
    balanceCents: readNumber(row.balance_cents),
    createdAt: readString(row.created_at),
  };
}

function mapTransaction(row: Record<string, SQLOutputValue>): BankTransaction {
  const type = readString(row.type);
  if (type !== "deposit" && type !== "withdrawal" && type !== "transfer") {
    throw new Error("Unexpected transaction type in database row");
  }
  return {
    id: readString(row.id),
    type,
    fromAccountId: readNullableString(row.from_account_id),
    toAccountId: readNullableString(row.to_account_id),
    amountCents: readNumber(row.amount_cents),
    createdAt: readString(row.created_at),
  };
}

export class BankingService {
  private readonly database: DatabaseSync;

  constructor(database: DatabaseSync) {
    this.database = database;
  }

  createAccount(ownerName: string): Account {
    const name = ownerName.trim();
    if (name.length === 0 || name.length > 120) {
      throw new BankingError(
        "Owner name must contain between 1 and 120 characters",
        400,
        "INVALID_OWNER_NAME",
      );
    }

    const account: Account = {
      id: randomUUID(),
      ownerName: name,
      balanceCents: 0,
      createdAt: new Date().toISOString(),
    };
    this.database
      .prepare(
        "INSERT INTO accounts (id, owner_name, balance_cents, created_at) VALUES (?, ?, 0, ?)",
      )
      .run(account.id, account.ownerName, account.createdAt);
    return account;
  }

  getAccount(accountId: string): Account {
    const row = this.database
      .prepare("SELECT * FROM accounts WHERE id = ?")
      .get(accountId);
    if (!row) {
      throw new BankingError("Account not found", 404, "ACCOUNT_NOT_FOUND");
    }
    return mapAccount(row);
  }

  deposit(accountId: string, amountCents: number): BankTransaction {
    this.validateAmount(amountCents);
    return this.inTransaction(() => {
      const account = this.getAccount(accountId);
      this.ensureBalanceCapacity(account.balanceCents, amountCents);
      this.database
        .prepare("UPDATE accounts SET balance_cents = balance_cents + ? WHERE id = ?")
        .run(amountCents, accountId);
      return this.recordTransaction("deposit", null, accountId, amountCents);
    });
  }

  withdraw(accountId: string, amountCents: number): BankTransaction {
    this.validateAmount(amountCents);
    return this.inTransaction(() => {
      const account = this.getAccount(accountId);
      if (account.balanceCents < amountCents) {
        throw new BankingError("Insufficient funds", 409, "INSUFFICIENT_FUNDS");
      }
      this.database
        .prepare("UPDATE accounts SET balance_cents = balance_cents - ? WHERE id = ?")
        .run(amountCents, accountId);
      return this.recordTransaction("withdrawal", accountId, null, amountCents);
    });
  }

  transfer(
    fromAccountId: string,
    toAccountId: string,
    amountCents: number,
  ): BankTransaction {
    this.validateAmount(amountCents);
    if (fromAccountId === toAccountId) {
      throw new BankingError(
        "Source and destination accounts must differ",
        400,
        "SAME_ACCOUNT_TRANSFER",
      );
    }

    return this.inTransaction(() => {
      const source = this.getAccount(fromAccountId);
      const destination = this.getAccount(toAccountId);
      if (source.balanceCents < amountCents) {
        throw new BankingError("Insufficient funds", 409, "INSUFFICIENT_FUNDS");
      }
      this.ensureBalanceCapacity(destination.balanceCents, amountCents);

      this.database
        .prepare("UPDATE accounts SET balance_cents = balance_cents - ? WHERE id = ?")
        .run(amountCents, fromAccountId);
      this.database
        .prepare("UPDATE accounts SET balance_cents = balance_cents + ? WHERE id = ?")
        .run(amountCents, toAccountId);
      return this.recordTransaction(
        "transfer",
        fromAccountId,
        toAccountId,
        amountCents,
      );
    });
  }

  listTransactions(accountId: string, limit = 50): BankTransaction[] {
    this.getAccount(accountId);
    const rows = this.database
      .prepare(
        `SELECT * FROM transactions
         WHERE from_account_id = ? OR to_account_id = ?
         ORDER BY created_at DESC, id DESC
         LIMIT ?`,
      )
      .all(accountId, accountId, limit);
    return rows.map(mapTransaction);
  }

  private validateAmount(amountCents: number): void {
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
      throw new BankingError(
        "Amount must be a positive integer number of cents",
        400,
        "INVALID_AMOUNT",
      );
    }
  }

  private ensureBalanceCapacity(balanceCents: number, amountCents: number): void {
    if (balanceCents > MAX_BALANCE_CENTS - amountCents) {
      throw new BankingError("Account balance limit exceeded", 409, "BALANCE_LIMIT");
    }
  }

  private recordTransaction(
    type: BankTransaction["type"],
    fromAccountId: string | null,
    toAccountId: string | null,
    amountCents: number,
  ): BankTransaction {
    const transaction: BankTransaction = {
      id: randomUUID(),
      type,
      fromAccountId,
      toAccountId,
      amountCents,
      createdAt: new Date().toISOString(),
    };
    this.database
      .prepare(
        `INSERT INTO transactions
         (id, type, from_account_id, to_account_id, amount_cents, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        transaction.id,
        transaction.type,
        transaction.fromAccountId,
        transaction.toAccountId,
        transaction.amountCents,
        transaction.createdAt,
      );
    return transaction;
  }

  private inTransaction<T>(operation: () => T): T {
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const result = operation();
      this.database.exec("COMMIT");
      return result;
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }
}
