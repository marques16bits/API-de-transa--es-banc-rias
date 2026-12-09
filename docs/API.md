# Referência da API

API REST simulada. Exemplos usam `http://localhost:3000` como endereço base e `curl` como cliente.

## Convenções

- Requisições com corpo enviam `Content-Type: application/json`.
- IDs de contas e transações são UUIDs.
- Horários são strings ISO 8601 em UTC.
- Valores monetários são inteiros positivos em **centavos**. Por exemplo, `1500` representa R$ 15,00. A API não aceita valores decimais.
- O saldo nunca pode ficar negativo e é limitado ao maior inteiro seguro do JavaScript.
- Nomes de titular são removidos de espaços nas extremidades e devem conter de 1 a 120 caracteres.
- O histórico retorna até 50 itens por padrão; `limit` pode ser de 1 a 100.

## Verificação de saúde

### `GET /health`

Confirma que o processo HTTP está respondendo.

**Resposta `200`:**

```json
{
  "status": "ok"
}
```

## Contas

### `POST /accounts`

Cria uma conta com saldo inicial zero.

**Corpo:**

```json
{
  "ownerName": "Maria Silva"
}
```

**Resposta `201`:**

```json
{
  "account": {
    "id": "c3f24eab-eb94-4373-ae26-d29b5d8e7df2",
    "ownerName": "Maria Silva",
    "balanceCents": 0,
    "createdAt": "2026-12-09T21:59:39.618Z"
  }
}
```

**Exemplo:**

```sh
curl -X POST http://localhost:3000/accounts \
  -H 'Content-Type: application/json' \
  -d '{"ownerName":"Maria Silva"}'
```

### `GET /accounts/:id`

Retorna os dados e o saldo atual da conta.

**Resposta `200`:**

```json
{
  "account": {
    "id": "c3f24eab-eb94-4373-ae26-d29b5d8e7df2",
    "ownerName": "Maria Silva",
    "balanceCents": 1500,
    "createdAt": "2026-12-09T21:59:39.618Z"
  }
}
```

**Exemplo:**

```sh
curl http://localhost:3000/accounts/c3f24eab-eb94-4373-ae26-d29b5d8e7df2
```

## Depósitos

### `POST /accounts/:id/deposits`

Adiciona o valor informado ao saldo e registra uma transação.

**Corpo:**

```json
{
  "amountCents": 1500
}
```

**Resposta `201`:**

```json
{
  "transaction": {
    "id": "d762bf60-6725-4a09-81db-ddc84b0ac27f",
    "type": "deposit",
    "fromAccountId": null,
    "toAccountId": "c3f24eab-eb94-4373-ae26-d29b5d8e7df2",
    "amountCents": 1500,
    "createdAt": "2026-12-09T22:00:06.563Z"
  },
  "account": {
    "id": "c3f24eab-eb94-4373-ae26-d29b5d8e7df2",
    "ownerName": "Maria Silva",
    "balanceCents": 1500,
    "createdAt": "2026-12-09T21:59:39.618Z"
  }
}
```

**Exemplo:**

```sh
curl -X POST http://localhost:3000/accounts/ID_DA_CONTA/deposits \
  -H 'Content-Type: application/json' \
  -d '{"amountCents":1500}'
```

## Saques

### `POST /accounts/:id/withdrawals`

Subtrai o valor do saldo e registra uma transação. Não permite saldo negativo.

**Corpo:**

```json
{
  "amountCents": 500
}
```

**Resposta `201`:** objeto com `transaction` e `account`, no mesmo formato do depósito.

**Exemplo:**

```sh
curl -X POST http://localhost:3000/accounts/ID_DA_CONTA/withdrawals \
  -H 'Content-Type: application/json' \
  -d '{"amountCents":500}'
```

Se não houver saldo suficiente, retorna `409` com o código `INSUFFICIENT_FUNDS`, sem alterar saldo ou histórico.

## Transferências

### `POST /accounts/:id/transfers`

Transfere centavos da conta indicada em `:id` para a conta de destino. A origem e o destino devem ser contas distintas. A operação e o registro são feitos em uma transação SQLite: ou todas as alterações são concluídas, ou nenhuma é aplicada.

**Corpo:**

```json
{
  "toAccountId": "UUID_DA_CONTA_DESTINO",
  "amountCents": 1250
}
```

**Resposta `201`:**

```json
{
  "transaction": {
    "id": "UUID_DA_TRANSACAO",
    "type": "transfer",
    "fromAccountId": "UUID_DA_CONTA_ORIGEM",
    "toAccountId": "UUID_DA_CONTA_DESTINO",
    "amountCents": 1250,
    "createdAt": "2026-12-09T22:10:00.000Z"
  }
}
```

**Exemplo:**

```sh
curl -X POST http://localhost:3000/accounts/ID_DA_ORIGEM/transfers \
  -H 'Content-Type: application/json' \
  -d '{"toAccountId":"ID_DO_DESTINO","amountCents":1250}'
```

Saldo insuficiente retorna `409` (`INSUFFICIENT_FUNDS`). Transferir para a mesma conta retorna `400` (`SAME_ACCOUNT_TRANSFER`).

## Histórico

### `GET /accounts/:id/transactions?limit=50`

Lista transações em que a conta aparece como origem ou destino, da mais recente para a mais antiga. O parâmetro `limit` é opcional; aceita inteiros de 1 a 100.

**Resposta `200`:**

```json
{
  "transactions": [
    {
      "id": "UUID_DA_TRANSACAO",
      "type": "transfer",
      "fromAccountId": "UUID_DA_ORIGEM",
      "toAccountId": "UUID_DO_DESTINO",
      "amountCents": 1250,
      "createdAt": "2026-12-09T22:10:00.000Z"
    }
  ]
}
```

**Exemplo:**

```sh
curl 'http://localhost:3000/accounts/ID_DA_CONTA/transactions?limit=20'
```

## Erros

Erros são retornados como JSON:

```json
{
  "error": {
    "code": "INSUFFICIENT_FUNDS",
    "message": "Insufficient funds"
  }
}
```

| HTTP | Código(s) | Quando ocorre |
| --- | --- | --- |
| `400` | `INVALID_REQUEST` | Parâmetros de caminho ou corpo inválidos. A resposta pode incluir `details` com os erros de validação. |
| `400` | `INVALID_JSON` | Corpo não é JSON válido. |
| `400` | `INVALID_LIMIT` | `limit` fora do intervalo 1–100 ou não inteiro. |
| `400` | `INVALID_OWNER_NAME` | Nome vazio ou com mais de 120 caracteres. |
| `400` | `INVALID_AMOUNT` | Valor não é um inteiro seguro positivo em centavos. |
| `400` | `SAME_ACCOUNT_TRANSFER` | Origem e destino da transferência são iguais. |
| `404` | `ACCOUNT_NOT_FOUND` | Conta solicitada não existe. |
| `404` | `NOT_FOUND` | Rota não existe. |
| `409` | `INSUFFICIENT_FUNDS` | Saque ou transferência excede o saldo disponível. |
| `409` | `BALANCE_LIMIT` | Operação excederia o limite de saldo representável com segurança. |
| `500` | `INTERNAL_ERROR` | Erro inesperado no servidor. Detalhes ficam no log do processo. |

## Persistência e consistência

O banco padrão fica em `data/bank.db`, criado automaticamente. Defina `DATABASE_PATH` para mudar o arquivo; `:memory:` cria um banco temporário. O SQLite aplica restrições de saldo e chaves estrangeiras. Depósitos, saques e transferências são aplicados em transações de banco; transferências atualizam as duas contas e gravam um único registro de transação.

## Escopo e segurança

Esta API é um protótipo didático local. Não possui login, autenticação, autorização, idempotência para repetição de requisições, proteção contra abuso, conformidade regulatória, integração com instituições financeiras nem garantias para produção. Não exponha o servidor à internet nem use dados ou dinheiro reais.
