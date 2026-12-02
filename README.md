# Balcão

Central de chamados. Clientes abrem chamados, uma IA faz a triagem (categoria e prioridade) em segundo plano,
atendentes assumem, respondem e resolvem, e o admin acompanha as estatísticas.

- `api/`: API em Express + Prisma (Postgres) e o worker de triagem, que é um processo separado.
- `web/`: front em React + Vite.
- `blackbox/`: suíte caixa-preta da API (o contrato HTTP).
- `kit-gates/`: kit que planta violações e confere se os gates as barram.

Agentes de código começam pelo [AGENTS.md](AGENTS.md).

## Como rodar

**Pré-requisitos:** Linux ou macOS (no Windows, WSL), Git, Docker com `docker compose` e Node.js 22 ou superior
(`.nvmrc`). Nada mais: o resto roda em container ou é instalado pela subida.

```bash
npm run up     # sobe tudo desta cópia (pode rodar de novo sem derrubar)
npm run down   # derruba tudo o que a subida desta cópia iniciou
npm run gates  # roda todas as verificações e lista as violações
```

`npm run up` parte de um clone limpo e:

- instala as dependências com `npm ci`, respeitando os lockfiles;
- sobe um Postgres só desta cópia;
- aplica as migrations e roda a seed;
- sobe a API, o worker de triagem e o front;
- ativa o hook de pre-commit.

No fim, informa:

```
Balcão no ar nesta cópia (/caminho/da/copia)
  API      http://localhost:4000   (health: http://localhost:4000/api/health)
  Front    http://localhost:5173
  Banco    postgresql://balcao:balcao@localhost:5432/balcao   (docker compose -p balcao-<cópia>)
  Anexos   /caminho/da/copia/.balcao/uploads
  Logs     /caminho/da/copia/.balcao/logs
  IA       fake
```

As portas mudam quando outra cópia já está usando as padrão. Use sempre os endereços impressos.
`npm run down -- --limpar` também apaga o banco e os anexos da cópia. Detalhes em [docs/ambiente.md](docs/ambiente.md).

A IA roda em modo **fake** por padrão: classifica por palavras-chave e não precisa de chave. Para usar a OpenAI,
coloque `AI_MODE=openai` e `OPENAI_API_KEY=...` em `api/.env` e rode `npm run up` de novo. Esses dois valores são preservados.

Testes:

```bash
cd api && npm test                                         # unitários (também rodam nos gates)
cd blackbox && npm ci && API_URL=<API impressa> npm test   # caixa-preta, com a cópia no ar
```

## Contas da seed

| Papel | E-mail | Senha |
|---|---|---|
| admin | admin@balcao.dev | Admin@123 |
| atendente | agente@balcao.dev | Agente@123 |
| cliente | cliente@balcao.dev | Cliente@123 |

A seed roda em toda subida e não duplica nada: usuários são localizados pelo e-mail e os chamados de exemplo por id fixo.

## Gates

`npm run gates` roda tudo em paralelo (cerca de 3 s) e não para na primeira falha. No fim, imprime uma linha por
violação (`<ID> <arquivo> — detalhe`; dependência sem uso traz também o nome) e sai com código 1 se houver alguma.

| ID | Regra | Ferramenta |
|---|---|---|
| G1 | Zero erro de tipo em `api/` e `web/` | `tsc --noEmit` |
| G2 | Lint sem erro nem warning (sem uso, `any` explícito, hooks) | ESLint + typescript-eslint |
| G3 | Testes unitários da API passam | vitest |
| G4 | `api/src/http/` não importa `@prisma/client` nem `repositories/` | dependency-cruiser |
| G5 | `process.env` só em `api/src/config/`; `import.meta.env` só em `web/src/config/` | ESLint (regra local) |
| G6 | `api/src/services/` não importa express, multer nem `http/`, nem só tipo | dependency-cruiser |
| G7 | `openai` só em `api/src/integrations/` | dependency-cruiser |
| G8 | `web/` não importa nada de `api/`, nem só tipo | dependency-cruiser |
| G9 | Nenhum import circular em `api/src/` e `web/src/` | dependency-cruiser |
| G10 | Nenhum arquivo, export (inclusive tipo) ou dependência sem uso | knip |
| R1 | Nenhum endereço fixo (host, URL, porta, `/tmp`) fora de `config/` | ESLint (regra local) |
| R2 | O worker (`api/src/jobs/`) não usa Prisma nem `repositories/` diretamente | dependency-cruiser |
| R3 | A seed (`api/prisma/`) é idempotente: só `upsert` | ESLint (regra local) |
| R4 | Resposta de erro HTTP só em `api/src/http/errors.ts` | ESLint (regra local) |

Para os imports só de tipo (G6 e G8), o dependency-cruiser roda com `tsPreCompilationDeps: true`. Comentários
de supressão não têm efeito (`noInlineConfig` no ESLint) e nenhum arquivo de `api/src` ou `web/src` é excluído
das ferramentas. As únicas exceções de caminho são as que definem a regra (`config/` na G5 e na R1, `http/errors.ts` na R4).

O **hook de pre-commit** (`.githooks/pre-commit`) roda `npm run gates -- --quick` (tipo, lint e regras de import)
e bloqueia o commit se falhar. Ele fica ativo depois do primeiro `npm run up`.

**Exemplos de violação das regras próprias.** Ficam em `kit-gates/violacoes/R1-*` a `R4-*`. Para aplicar cada um
(o kit planta, roda os gates, confere a linha e desfaz), com o `git status` limpo:

```bash
bash kit-gates/verificar.sh . "npm run gates" R1
bash kit-gates/verificar.sh . "npm run gates" R2
bash kit-gates/verificar.sh . "npm run gates" R3
bash kit-gates/verificar.sh . "npm run gates" R4
```

A motivação de cada regra própria e a forma manual de aplicar os exemplos estão em [docs/gates.md](docs/gates.md).

## Decisões

**Como as cópias foram isoladas.**
- Cada clone ou worktree ganha uma identidade derivada do caminho absoluto, que vira o nome do projeto
  `docker compose`. Assim cada cópia tem o seu container Postgres e o seu volume.
- As portas da API, do front e do banco são escolhidas livres na primeira subida e reaproveitadas nas seguintes.
- O `npm run up` gera a configuração de cada cópia: `api/.env` (banco, porta, CORS, pasta de anexos, segredo JWT) e
  `web/.env.local` (URL da API), então cada front conversa com a própria API.
- Anexos, logs, PIDs e portas ficam em `.balcao/`, dentro da cópia.
- O `npm run down` só encerra processos registrados e cuja linha de comando cita o caminho daquela cópia.
- A seed virou idempotente para a subida poder rodar sempre.

**Como as violações que já existiam foram corrigidas.** Os gates foram escritos primeiro e acenderam 99 violações.
O código foi corrigido guiado pela saída deles, sem supressões:
- **G4 e R2:** nasceu `api/src/composition/`, o único lugar que junta configuração, repositories, integrações e
  services. As rotas viraram fábricas que recebem services, e health, stats, `/me` e `suggest-reply` ganharam
  service e repository. O worker usa `TriageService`.
- **G6 e R4:** os services lançam `DomainError` (com o mesmo código e a mesma mensagem de antes), e
  `http/errors.ts` traduz para o mesmo status. O `AttachmentService` recebe o arquivo em vez do `Request` do Express.
- **G5 e R1:** a configuração é lida só em `config/` e entra por injeção.
- **G7:** a chamada à OpenAI na rota foi trocada pelo `ai-client`.
- **G8:** o front declara os próprios tipos.
- **G9:** `formatTicketRef` foi para o domínio, quebrando o ciclo entre `ticket-service` e `notification-service`.
- **G10:** saíram `legacy-sla`, `calculateSlaDeadline`, `formatCurrency`, `lodash` e `axios`.
- **G2:** os `any` foram trocados por tipos reais ou `unknown`.

A suíte caixa-preta passou com 51 de 51 antes e depois.

**O que mudou na documentação para agentes.**
- O `CLAUDE.md` antigo mandava rodar comandos que não existiam (`npm run migrate`), citava pastas que não existiam
  (`controllers/`, `api/tests/`), proibia testes em `src/` e recomendava `any`, `kill -9` e "nunca rodar a seed
  duas vezes".
- Ele foi substituído por um ponteiro para o [AGENTS.md](AGENTS.md), um índice de até 60 linhas: como subir,
  derrubar e rodar os gates, as contas, as regras de camada e onde está o detalhe.
- O detalhe ficou em `docs/`. Todo comando citado existe e foi executado.

## Registro de incidentes

Erros reais dos agentes durante este trabalho e a mudança no harness que impede cada um de se repetir:
[docs/incidentes.md](docs/incidentes.md).
