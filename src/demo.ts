import { once } from "node:events";
import type { Server } from "node:http";
import { createApp } from "./app.js";
import type { Account } from "./bank.js";
import { BankingService } from "./bank.js";
import { createDatabase } from "./database.js";

interface AccountResponse {
  account: Account;
}

interface TransactionResponse {
  transaction: { id: string; type: string; amountCents: number };
}

async function main(): Promise<void> {
  const database = createDatabase(":memory:");
  const server: Server = createApp(new BankingService(database)).listen(0);

  try {
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Could not determine the demo server address");
    }
    const baseUrl = `http://127.0.0.1:${address.port}`;

    async function request<T>(
      path: string,
      method = "GET",
      body?: object,
    ): Promise<T> {
      const options: RequestInit = { method };
      if (body) {
        options.headers = { "content-type": "application/json" };
        options.body = JSON.stringify(body);
      }

      const response = await fetch(`${baseUrl}${path}`, options);
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(`Demo request failed (${response.status}): ${JSON.stringify(result)}`);
      }
      return result as T;
    }

    console.log("Demonstração da API de transações bancárias");

    const maria = await request<AccountResponse>("/accounts", "POST", {
      ownerName: "Maria Silva",
    });
    const joao = await request<AccountResponse>("/accounts", "POST", {
      ownerName: "João Santos",
    });
    console.log(`✓ Contas criadas: ${maria.account.ownerName} e ${joao.account.ownerName}`);

    const deposit = await request<TransactionResponse>(
      `/accounts/${maria.account.id}/deposits`,
      "POST",
      { amountCents: 5000 },
    );
    console.log(`✓ Depósito: R$ ${(deposit.transaction.amountCents / 100).toFixed(2)}`);

    const transfer = await request<TransactionResponse>(
      `/accounts/${maria.account.id}/transfers`,
      "POST",
      { toAccountId: joao.account.id, amountCents: 1250 },
    );
    console.log(`✓ Transferência: R$ ${(transfer.transaction.amountCents / 100).toFixed(2)}`);

    const withdrawal = await request<TransactionResponse>(
      `/accounts/${joao.account.id}/withdrawals`,
      "POST",
      { amountCents: 250 },
    );
    console.log(`✓ Saque: R$ ${(withdrawal.transaction.amountCents / 100).toFixed(2)}`);

    const [mariaBalance, joaoBalance] = await Promise.all([
      request<AccountResponse>(`/accounts/${maria.account.id}`),
      request<AccountResponse>(`/accounts/${joao.account.id}`),
    ]);

    const currency = new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    });
    console.log("\nSaldos finais:");
    console.log(
      `- ${mariaBalance.account.ownerName}: ${currency.format(mariaBalance.account.balanceCents / 100)}`,
    );
    console.log(
      `- ${joaoBalance.account.ownerName}: ${currency.format(joaoBalance.account.balanceCents / 100)}`,
    );
    console.log("\nDemonstração concluída. Nenhum dado persistente foi alterado.");
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    database.close();
  }
}

await main();
