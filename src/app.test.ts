import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, it } from "node:test";
import type { Server } from "node:http";
import { createApp } from "./app.js";
import { BankingService } from "./bank.js";
import { createDatabase } from "./database.js";
import type { DatabaseSync } from "node:sqlite";

describe("HTTP API", () => {
  let server: Server;
  let database: DatabaseSync;
  let baseUrl: string;

  beforeEach(async () => {
    database = createDatabase(":memory:");
    const app = createApp(new BankingService(database));
    server = app.listen(0);
    await once(server, "listening");
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    server.close();
    await once(server, "close");
    database.close();
  });

  it("creates an account and returns its initial balance", async () => {
    const createResponse = await fetch(`${baseUrl}/accounts`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ownerName: "Ada Lovelace" }),
    });
    assert.equal(createResponse.status, 201);
    const created = (await createResponse.json()) as {
      account: { id: string; balanceCents: number };
    };

    const getResponse = await fetch(`${baseUrl}/accounts/${created.account.id}`);
    assert.equal(getResponse.status, 200);
    const result = (await getResponse.json()) as {
      account: { balanceCents: number };
    };
    assert.equal(result.account.balanceCents, 0);
  });

  it("returns a structured client error for an invalid amount", async () => {
    const response = await fetch(`${baseUrl}/accounts`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ownerName: "Test" }),
    });
    const created = (await response.json()) as { account: { id: string } };
    const depositResponse = await fetch(
      `${baseUrl}/accounts/${created.account.id}/deposits`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ amountCents: 0 }),
      },
    );
    assert.equal(depositResponse.status, 400);
    const result = (await depositResponse.json()) as {
      error: { code: string };
    };
    assert.equal(result.error.code, "INVALID_REQUEST");
  });
});
