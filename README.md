# API de transações bancárias

API REST **simulada** para criar contas e realizar depósitos, saques e transferências. Projeto educacional e de desenvolvimento local: não se conecta a bancos, não movimenta dinheiro real e não deve receber dados financeiros reais.

## Recursos

- Criação e consulta de contas.
- Depósitos e saques com valores representados em centavos inteiros.
- Transferências atômicas entre contas: ambas as contas são atualizadas ou nenhuma delas é.
- Histórico de transações por conta.
- Persistência local em SQLite.
- Validação de entradas e respostas de erro em JSON.
- Demonstração automática e testes automatizados.

## Requisitos

- Node.js 22.5 ou superior (usa `node:sqlite`).
- npm.

## Instalação e execução

Na pasta do projeto:

```sh
npm install
npm run dev
```

O servidor fica disponível em `http://localhost:3000`. Para verificar:

```sh
curl http://localhost:3000/health
```

Para executar a versão compilada:

```sh
npm run build
npm start
```

## Demonstração automática

Em outro terminal, execute:

```sh
npm run demo
```

O comando inicia uma API temporária em memória, cria duas contas e faz um depósito, uma transferência e um saque por HTTP. Ao final, mostra os saldos calculados. Essa demonstração é isolada e **não modifica** o banco de dados persistente.

Saída esperada:

```text
Demonstração da API de transações bancárias
✓ Contas criadas: Maria Silva e João Santos
✓ Depósito: R$ 50.00
✓ Transferência: R$ 12.50
✓ Saque: R$ 2.50

Saldos finais:
- Maria Silva: R$ 37,50
- João Santos: R$ 10,00

Demonstração concluída. Nenhum dado persistente foi alterado.
```

## Exemplo rápido

Crie uma conta:

```sh
curl -X POST http://localhost:3000/accounts \
  -H 'Content-Type: application/json' \
  -d '{"ownerName":"Maria Silva"}'
```

Copie o `id` retornado e use-o nas próximas chamadas. Para depositar R$ 15,00:

```sh
curl -X POST http://localhost:3000/accounts/ID_DA_CONTA/deposits \
  -H 'Content-Type: application/json' \
  -d '{"amountCents":1500}'
```

O contrato completo dos endpoints, exemplos de respostas e erros está em [docs/API.md](./docs/API.md).

## Configuração

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `PORT` | `3000` | Porta HTTP (inteiro entre 1 e 65535). |
| `DATABASE_PATH` | `./data/bank.db` | Caminho do arquivo SQLite. Use `:memory:` para um banco temporário. |

Exemplo:

```sh
PORT=3001 DATABASE_PATH=./data/dev.db npm run dev
```

O diretório do banco é criado automaticamente. Arquivos de banco, dependências, build e `.env` estão excluídos do Git.

## Testes

```sh
npm test
```

O comando compila o TypeScript e executa os testes da camada de negócio e da API HTTP. Também é possível executar apenas a compilação com `npm run build`.

## Estrutura do projeto

```text
src/
  app.ts          Rotas HTTP, validação e tratamento de erros
  app.test.ts     Testes de integração HTTP
  bank.ts         Regras de negócio e operações financeiras simuladas
  bank.test.ts    Testes de saldo, transações e atomicidade
  database.ts     Banco SQLite, tabelas e índices
  demo.ts         Demonstração ponta a ponta em memória
  server.ts       Inicialização e encerramento do servidor
docs/
  API.md          Referência detalhada da API
```

## Limitações e segurança

Este projeto não implementa autenticação, autorização, idempotência de requisições, limites operacionais, auditoria regulatória ou integração bancária. A API não deve ser exposta publicamente nem usada em produção financeira sem uma revisão de segurança e uma arquitetura apropriada.
