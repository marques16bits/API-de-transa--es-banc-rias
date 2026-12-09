import { createApp } from "./app.js";
import { BankingService } from "./bank.js";
import { createDatabase } from "./database.js";

const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535");
}

const database = createDatabase();
const app = createApp(new BankingService(database));
const server = app.listen(port, () => {
  console.log(`Bank transactions API listening on port ${port}`);
});

function shutdown(): void {
  server.close(() => {
    database.close();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
