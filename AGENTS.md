# AGENTS.md — Balcão

Central de chamados: API (Express + Prisma + Postgres), worker de triagem e front (React + Vite).
Este arquivo é o índice; o detalhe está em `docs/`. Para humanos: `README.md`.

## Ambiente (cada clone ou worktree é isolado)
- Pré-requisitos: Node 22+ (`.nvmrc`) e Docker com `docker compose`.
- Subir: `npm run up`. Instala dependências, sobe o Postgres desta cópia, migra, roda a seed e sobe API,
  worker e front. No fim imprime as URLs, o banco e a pasta de anexos. Pode rodar de novo sem derrubar.
- Derrubar: `npm run down` (só esta cópia; `npm run down -- --limpar` apaga também banco e anexos).
- Logs em `.balcao/logs/`. `api/.env` e `web/.env.local` são gerados pela subida: não edite à mão.
- Não fixe porta, não mate processo por porta e não rode `docker compose` direto: use up/down.

## Contas da seed
| Papel | E-mail | Senha |
|---|---|---|
| admin | admin@balcao.dev | Admin@123 |
| atendente | agente@balcao.dev | Agente@123 |
| cliente | cliente@balcao.dev | Cliente@123 |

## Gates (rode antes de dizer que terminou)
- `npm run gates`: tudo. Termina com uma linha por violação: `<ID> <arquivo> — detalhe`. Sai ≠ 0 se falhar.
- `npm run gates -- --quick`: tipo, lint e imports; é o que o pre-commit (`.githooks/pre-commit`) roda.
- Corrija a causa. Proibido: `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `@ts-nocheck`,
  tirar arquivo da verificação e `git commit --no-verify`.
- Mexeu em `eslint.config.mjs`, `.dependency-cruiser.cjs`, `knip.json` ou `scripts/gates*`? Com o
  `git status` limpo, rode `bash kit-gates/verificar.sh . "npm run gates"`: tudo tem que sair `barrada`.
- Contrato HTTP (não pode mudar): `cd blackbox && npm ci && API_URL=<API> npm test`, onde `<API>` é a
  URL que `npm run up` imprimiu.

## Camadas (api/src) — regras em docs/arquitetura.md
- `http/` usa `services/`; nunca `repositories/` nem `@prisma/client` (G4).
- `services/` não importa express, multer nem `http/`, nem só tipo (G6). Erro de negócio: `DomainError`
  (`domain/errors.ts`); `http/errors.ts` traduz em status. Resposta de erro só ali (R4).
- `jobs/` usa services via `composition/`; nunca Prisma nem `repositories/` (R2).
- `composition/` monta repositories + services; `config/` é o único que lê `process.env` (G5).
- `openai` só em `integrations/` (G7). Sem ciclos (G9). Sem arquivo, export ou dependência sem uso (G10).
- Front: `import.meta.env` só em `web/src/config/` (G5); `web/` nunca importa `api/`, nem tipos (G8).
- Endereço (host, URL, porta, `/tmp`) só em `config/` (R1). Seed só com `upsert` (R3).

## Dependências e testes
- Instalar: o `npm run up` roda `npm ci` (respeita o lockfile). Nova dependência: `npm install <pkg>` na pasta.
- Remover: `npm run remover-dependencia -- <api|web> <nome>` (nunca `npm uninstall`: reescreve o lockfile).
- Testes unitários ficam ao lado do código (`api/src/**/*.test.ts`), sem banco: `cd api && npm test`.

## Onde está o detalhe
- `docs/ambiente.md`: isolamento das cópias, portas, estado em `.balcao/`.
- `docs/gates.md`: cada regra, a ferramenta e os exemplos de violação das regras próprias.
- `docs/arquitetura.md`: camadas e como cada rota chega ao banco.
- `docs/incidentes.md`: erros de agentes e o que o harness mudou por causa deles.
