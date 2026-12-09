import express, {
  type ErrorRequestHandler,
  type Request,
  type Response,
} from "express";
import { z } from "zod";
import { BankingError, BankingService } from "./bank.js";

const accountIdSchema = z.string().uuid();
const amountSchema = z.number().int().positive().safe();
const accountParamsSchema = z.object({ id: accountIdSchema });
const createAccountSchema = z.object({
  ownerName: z.string().trim().min(1).max(120),
});
const amountBodySchema = z.object({ amountCents: amountSchema });
const transferBodySchema = z.object({
  toAccountId: accountIdSchema,
  amountCents: amountSchema,
});

function parseParams<T extends z.ZodType>(
  schema: T,
  request: Request,
  response: Response,
): z.output<T> | undefined {
  const result = schema.safeParse(request.params);
  if (!result.success) {
    response.status(400).json({
      error: {
        code: "INVALID_REQUEST",
        message: "Invalid path parameters",
        details: result.error.issues,
      },
    });
    return undefined;
  }
  return result.data;
}

function parseBody<T extends z.ZodType>(
  schema: T,
  request: Request,
  response: Response,
): z.output<T> | undefined {
  const result = schema.safeParse(request.body);
  if (!result.success) {
    response.status(400).json({
      error: {
        code: "INVALID_REQUEST",
        message: "Invalid request body",
        details: result.error.issues,
      },
    });
    return undefined;
  }
  return result.data;
}

export function createApp(bank: BankingService): express.Express {
  const app = express();
  app.use(express.json({ limit: "16kb" }));

  app.get("/health", (_request, response) => {
    response.json({ status: "ok" });
  });

  app.post("/accounts", (request, response) => {
    const body = parseBody(createAccountSchema, request, response);
    if (!body) return;
    response.status(201).json({ account: bank.createAccount(body.ownerName) });
  });

  app.get("/accounts/:id", (request, response) => {
    const params = parseParams(accountParamsSchema, request, response);
    if (!params) return;
    response.json({ account: bank.getAccount(params.id) });
  });

  app.get("/accounts/:id/transactions", (request, response) => {
    const params = parseParams(accountParamsSchema, request, response);
    if (!params) return;
    const rawLimit = request.query.limit;
    const limit = rawLimit === undefined ? 50 : Number(rawLimit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      response.status(400).json({
        error: {
          code: "INVALID_LIMIT",
          message: "limit must be an integer between 1 and 100",
        },
      });
      return;
    }
    response.json({
      transactions: bank.listTransactions(params.id, limit),
    });
  });

  app.post("/accounts/:id/deposits", (request, response) => {
    const params = parseParams(accountParamsSchema, request, response);
    if (!params) return;
    const body = parseBody(amountBodySchema, request, response);
    if (!body) return;
    const transaction = bank.deposit(params.id, body.amountCents);
    response.status(201).json({
      transaction,
      account: bank.getAccount(params.id),
    });
  });

  app.post("/accounts/:id/withdrawals", (request, response) => {
    const params = parseParams(accountParamsSchema, request, response);
    if (!params) return;
    const body = parseBody(amountBodySchema, request, response);
    if (!body) return;
    const transaction = bank.withdraw(params.id, body.amountCents);
    response.status(201).json({
      transaction,
      account: bank.getAccount(params.id),
    });
  });

  app.post("/accounts/:id/transfers", (request, response) => {
    const params = parseParams(accountParamsSchema, request, response);
    if (!params) return;
    const body = parseBody(transferBodySchema, request, response);
    if (!body) return;
    const transaction = bank.transfer(
      params.id,
      body.toAccountId,
      body.amountCents,
    );
    response.status(201).json({ transaction });
  });

  app.use((_request, response) => {
    response.status(404).json({
      error: { code: "NOT_FOUND", message: "Route not found" },
    });
  });

  const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
    if (error instanceof BankingError) {
      response.status(error.statusCode).json({
        error: { code: error.code, message: error.message },
      });
      return;
    }
    if (error instanceof SyntaxError && "body" in error) {
      response.status(400).json({
        error: { code: "INVALID_JSON", message: "Request body must be valid JSON" },
      });
      return;
    }
    console.error("Unhandled API error", error);
    response.status(500).json({
      error: { code: "INTERNAL_ERROR", message: "Internal server error" },
    });
  };
  app.use(errorHandler);

  return app;
}
