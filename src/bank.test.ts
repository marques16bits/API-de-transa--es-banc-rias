import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import type { DatabaseSync } from "node:sqlite";
import { BankingError, BankingService } from "./bank.js";
import { createDatabase } from "./database.js";

describe("BankingService", () => {
  let database: DatabaseSync;
  let bank: BankingService;

  beforeEach(() => {
    database = createDatabase(":memory:");
    bank = new BankingService(database);
  });

  afterEach(() => {
    database.close();
  });

  it("deposits and withdraws integer cents", () => {
    const account = bank.createAccount("Ada Lovelace");
    bank.deposit(account.id, 1250);
    bank.withdraw(account.id, 250);

    assert.equal(bank.getAccount(account.id).balanceCents, 1000);
    assert.deepEqual(
      bank.listTransactions(account.id).map((transaction) => transaction.type),
      ["withdrawal", "deposit"],
    );
  });

  it("does not change balances or record a transaction after an overdraft", () => {
    const account = bank.createAccount("Grace Hopper");

    assert.throws(
      () => bank.withdraw(account.id, 1),
      (error: unknown) =>
        error instanceof BankingError && error.code === "INSUFFICIENT_FUNDS",
    );
    assert.equal(bank.getAccount(account.id).balanceCents, 0);
    assert.deepEqual(bank.listTransactions(account.id), []);
  });

  it("transfers atomically between accounts", () => {
    const source = bank.createAccount("Source");
    const destination = bank.createAccount("Destination");
    bank.deposit(source.id, 5000);
    const transaction = bank.transfer(source.id, destination.id, 1750);

    assert.equal(bank.getAccount(source.id).balanceCents, 3250);
    assert.equal(bank.getAccount(destination.id).balanceCents, 1750);
    assert.equal(transaction.type, "transfer");
    assert.equal(bank.listTransactions(source.id).length, 2);
    assert.equal(bank.listTransactions(destination.id).length, 1);
  });

  it("rolls back a transfer when the source has insufficient funds", () => {
    const source = bank.createAccount("Source");
    const destination = bank.createAccount("Destination");
    bank.deposit(source.id, 100);

    assert.throws(
      () => bank.transfer(source.id, destination.id, 101),
      (error: unknown) =>
        error instanceof BankingError && error.code === "INSUFFICIENT_FUNDS",
    );
    assert.equal(bank.getAccount(source.id).balanceCents, 100);
    assert.equal(bank.getAccount(destination.id).balanceCents, 0);
    assert.equal(bank.listTransactions(source.id).length, 1);
    assert.equal(bank.listTransactions(destination.id).length, 0);
  });

  it("rejects amounts that are not positive safe integers", () => {
    const account = bank.createAccount("Test");
    assert.throws(
      () => bank.deposit(account.id, 1.5),
      (error: unknown) =>
        error instanceof BankingError && error.code === "INVALID_AMOUNT",
    );
  });
});
