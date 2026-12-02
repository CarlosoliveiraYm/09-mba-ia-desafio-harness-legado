# Gates

`npm run gates` roda todas as verificações em paralelo, **não para na primeira falha** e termina com uma lista
de violações, uma por linha:

```
G4 api/src/http/routes/stats.ts — importa api/src/repositories/prisma.ts
G10 api/package.json — left-pad (dependência sem uso)
```

Sai com código 1 se houver qualquer linha. Se uma ferramenta quebra (config inválida, crash), isso também vira
violação: um gate que não roda nunca passa calado. `npm run gates -- --quick` roda só tipo, lint e imports.
É o que o pre-commit (`.githooks/pre-commit`) executa; o hook é ativado por `npm run up` via
`git config core.hooksPath .githooks`.

Orquestrador: `scripts/gates.mjs`. Atalhos: `npm run lint`, `npm run deps`, `npm run deadcode`.

## Regras

| ID | Regra | Ferramenta (config) |
|---|---|---|
| G1 | Zero erro de tipo em `api/` e `web/` | `tsc --noEmit` de cada pacote (`api/tsconfig.json`, `web/tsconfig.json`, que inclui `vite.config.ts`) |
| G2 | Lint sem erro nem warning (variável/import sem uso, `any` explícito, hooks do React) | ESLint + typescript-eslint (`eslint.config.mjs`), `noInlineConfig` |
| G3 | Testes unitários `api/src/**/*.test.ts` passam | vitest (`api/vitest.config.mts`) |
| G4 | `api/src/http/` não importa `@prisma/client` nem `api/src/repositories/` | dependency-cruiser (`.dependency-cruiser.cjs`) |
| G5 | `process.env` só em `api/src/config/`; `import.meta.env` só em `web/src/config/` | ESLint, regra `balcao/G5` (`scripts/gates/eslint-regras.mjs`) |
| G6 | `api/src/services/` não importa express, multer nem `api/src/http/` (nem `import type`) | dependency-cruiser |
| G7 | `openai` só em `api/src/integrations/` | dependency-cruiser |
| G8 | `web/` não importa nada de `api/` (nem `import type`) | dependency-cruiser |
| G9 | Nenhum import circular em `api/src/` e `web/src/` (uma linha por arquivo do ciclo) | dependency-cruiser |
| G10 | Nenhum arquivo, export (inclusive tipo) ou dependência sem uso em `api/` e `web/` | knip (`knip.json`); tag `@public`/`@beta`/`@alias` no JSDoc também é G10, porque o knip sempre ignora esses exports |
| R1 | Nenhum endereço fixo (host, URL, porta 4000/5173/5432, `/tmp/`) fora de `config/` | ESLint, `balcao/R1` |
| R2 | `api/src/jobs/` não importa `@prisma/client` nem `api/src/repositories/` | dependency-cruiser |
| R3 | `api/prisma/**` (seed) não usa `create`/`createMany`/`$executeRaw`: só `upsert` | ESLint, `balcao/R3` |
| R4 | Em `api/src/http/`, resposta de erro só em `errors.ts` (`res.status(≥400)`, `{ error }`) | ESLint, `balcao/R4` |

`import type` conta: o dependency-cruiser roda com `tsPreCompilationDeps: true`, que mantém no grafo os imports
que o TypeScript apagaria na compilação. As únicas exceções de caminho são as que definem a regra
(`config/` em G5 e R1, `http/errors.ts` em R4). Nenhum arquivo de `api/src` ou `web/src` fica fora das ferramentas.

## Regras próprias: por que existem

- **R1, sem endereço fixo.** O Balcão nasceu achando que era a única cópia: porta 4000 em `main.ts`,
  `http://localhost:4000` três vezes no front, CORS em `localhost:5173` e anexos em `/tmp/balcao/uploads`.
  A segunda worktree herdava tudo isso e colidia. Endereço agora vem da configuração da cópia.
- **R2, worker só via camadas.** O worker abria um `PrismaClient` próprio com `process.env.DATABASE_URL`,
  fora da validação de config e de qualquer repository. Ele agora usa `TriageService` montado em `composition/`.
- **R3, seed idempotente.** `npm run up` roda a seed em toda subida. A seed antiga usava `create` e quebrava
  na segunda vez (P2002, e-mail duplicado); a doc antiga mandava "nunca rodar a seed duas vezes".
- **R4, erro HTTP só pelo handler.** O middleware de auth e o health montavam `{ error, message }` na mão,
  cada um do seu jeito. Com um único tradutor (`http/errors.ts`), o formato do contrato não deriva.

## Como aplicar os exemplos de violação das regras próprias

Os exemplos ficam em `kit-gates/violacoes/R*` no formato do kit (arquivo `.modelo` + `manifesto`). Com o
`git status` limpo:

```bash
bash kit-gates/verificar.sh . "npm run gates" R1   # R1-a (API) e R1-b (front)
bash kit-gates/verificar.sh . "npm run gates" R2
bash kit-gates/verificar.sh . "npm run gates" R3
bash kit-gates/verificar.sh . "npm run gates" R4
```

O kit copia o arquivo para o repositório, roda os gates, confere a linha `R<n> <arquivo>` e desfaz tudo.
Para ver à mão, copie o `.modelo` (ex.: `kit-gates/violacoes/R4-erro-montado-na-rota/arquivos/api/src/http/routes/ping.ts.modelo`
para `api/src/http/routes/ping.ts`), rode `npm run gates` e apague o arquivo.

## Mexeu na configuração de um gate?

Uma opção errada desliga uma regra sem aviso e os gates continuam verdes (ver `docs/incidentes.md`, I1).
Depois de mudar `eslint.config.mjs`, `.dependency-cruiser.cjs`, `knip.json` ou `scripts/gates*`, commite e rode
o kit completo: `bash kit-gates/verificar.sh . "npm run gates"`. Todas as violações têm que sair `barrada`.
