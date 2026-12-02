# Ambiente por cópia

Cada clone ou worktree do Balcão é uma **cópia**, com portas, banco, anexos, worker e logs próprios. Duas cópias
rodam ao mesmo tempo na mesma máquina sem dividir nada.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run up` | Sobe tudo desta cópia. Idempotente: rodar de novo reinicia API, worker e front e mantém portas e dados. |
| `npm run down` | Encerra API, worker, front e o Postgres desta cópia. Mantém o volume do banco. |
| `npm run down -- --limpar` | Igual, e apaga também o volume do banco e a pasta de anexos. |

## O que `npm run up` faz (`scripts/up.mjs`)

1. Confere Node ≥ 22 e Docker.
2. Encerra os processos que a subida anterior desta cópia deixou (PIDs em `.balcao/state.json`).
3. Escolhe as portas: reaproveita as da cópia se ainda estiverem livres; senão procura a próxima livre a partir de
   4000 (API), 5173 (front) e 5432 (Postgres). A porta do Postgres de um container já no ar é mantida.
4. Gera `api/.env` (banco, porta, `CORS_ORIGIN`, `UPLOAD_DIR`, `JWT_SECRET` próprio, `AI_MODE=fake`) e
   `web/.env.local` (`VITE_API_URL`). Se `api/.env` já tinha `AI_MODE`/`OPENAI_API_KEY`, eles são preservados.
5. `docker compose -p balcao-<cópia> up -d --wait`: um container e um volume por cópia.
6. `npm ci` na raiz, em `api/` e em `web/`, só quando o lockfile mudou (carimbo em `node_modules/.balcao-lock`).
7. `prisma generate`, `prisma migrate deploy` e a seed, que é idempotente (ver R3 em `docs/gates.md`).
8. Sobe API (`tsx watch`), worker (`tsx watch`) e front (`vite --port <porta> --strictPort`) como processos
   destacados, com logs em `.balcao/logs/`.
9. Ativa o hook de pre-commit (`git config core.hooksPath .githooks`), espera o `/api/health` e o front
   responderem e imprime:

```
Balcão no ar nesta cópia (/caminho/da/copia)
  API      http://localhost:4001   (health: http://localhost:4001/api/health)
  Front    http://localhost:5174
  Banco    postgresql://balcao:balcao@localhost:5433/balcao   (docker compose -p balcao-copia-b-9be516)
  Anexos   /caminho/da/copia/.balcao/uploads
  Logs     /caminho/da/copia/.balcao/logs
  IA       fake
```

## Identidade da cópia

`scripts/lib/copia.mjs` deriva o nome `balcao-<pasta>-<hash do caminho absoluto>`. Duas pastas com o mesmo nome
em lugares diferentes geram projetos diferentes. O `npm run down` só encerra processo cuja linha de comando cita o
caminho desta cópia, então um PID reaproveitado pelo sistema nunca é morto por engano.

## Estado (`.balcao/`, ignorado pelo Git)

- `state.json`: portas, PIDs e o segredo JWT da cópia.
- `logs/api.log`, `logs/worker.log`, `logs/web.log`.
- `uploads/`: anexos dos chamados desta cópia.

## Problemas comuns

- **Node antigo**: a subida para com `Node X detectado; o Balcão exige Node >= 22`. Troque de versão (`.nvmrc`).
- **Algo não subiu**: a subida mostra o fim do log de quem falhou. Os logs completos ficam em `.balcao/logs/`.
- **Chamado parado em "Em triagem"**: veja `.balcao/logs/worker.log`; `npm run up` reinicia o worker.
- **Testes de integração** (`cd api && npm run test:integration`): usam `DATABASE_URL_TEST`, que aponta para
  `balcao_test` no Postgres da cópia. Prepare a base uma vez:
  `docker compose -p <projeto impresso pela subida> exec db psql -U balcao -c "CREATE DATABASE balcao_test"` e,
  dentro de `api/`, `DATABASE_URL=<valor de DATABASE_URL_TEST em api/.env> npx prisma migrate deploy`.
