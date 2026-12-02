# Registro de incidentes

Erros reais cometidos por agentes (Claude Code e os subagentes dele) durante a instalação do harness. Cada
entrada diz o que aconteceu, que mudança no harness impede a repetição e o commit dessa mudança
(`git show --stat <hash>`).

## I1 — Uma opção do dependency-cruiser desligou G6, G7 e R2 sem aviso

**O que aconteceu.** Ao configurar o `.dependency-cruiser.cjs`, o agente pôs `options.exclude: node_modules`
para "não analisar dependências de terceiros". O `exclude` remove do grafo todo módulo que casa com o padrão
**antes** de avaliar as regras. Com isso sumiram três violações reais do código: `import type { Request } from 'express'`
no `attachment-service` (G6), `import OpenAI from 'openai'` na rota de tickets (G7) e `@prisma/client` no worker (R2).
A ferramenta não deu erro nem aviso: os gates simplesmente reportavam menos. A lacuna só apareceu na
conferência contra o diagnóstico feito à mão.

**Mudança no harness.** A config usa só `doNotFollow` e traz um aviso no próprio arquivo, no ponto onde o erro
aconteceu. O `AGENTS.md` e o `docs/gates.md` obrigam rodar o kit completo
(`bash kit-gates/verificar.sh . "npm run gates"`) depois de mexer em qualquer config de gate. O kit tem
violações de G6, G7 e R2 com import de pacote npm, então essa classe de erro fica `NÃO BARRADA` no kit.

**Commit:** `5c2f071` (aviso na config e regra no AGENTS.md). A correção da config em si entrou em `44e289e`.

## I2 — Um seletor inválido derrubou o ESLint inteiro

**O que aconteceu.** Na regra G5, o agente montou o seletor esquery com uma constante interpolada, e o resultado
ficou `VariableDeclarator[init[name='process']]`, sintaxe inválida. O ESLint abortou com "Oops! Something went
wrong" e não gerou nenhum relatório. Um orquestrador que só lesse o JSON de saída veria "zero violações" e
deixaria passar G2, G5, R1, R3 e R4 de uma vez.

**Mudança no harness.** `scripts/gates.mjs` trata ferramenta quebrada como violação. Se uma ferramenta sai com
erro sem relatório válido (ESLint, tsc, vitest, dependency-cruiser ou knip), o gate imprime
`G2 eslint.config.mjs — eslint falhou: ...` (ou o equivalente) e sai com 1. Um gate que não roda nunca passa.

**Commit:** `44e289e`.

## I3 — G9 citava só o primeiro arquivo de cada ciclo

**O que aconteceu.** O dependency-cruiser reporta um ciclo uma única vez, a partir de um dos módulos. No teste de
variantes com um ciclo de três arquivos (`c1 → c2 → c3 → c1`), só `c1.ts` aparecia na lista final. Um corretor
que plantasse o ciclo e procurasse `c2.ts` veria o resultado "sem o arquivo", embora o gate tivesse falhado.
O kit-gates não pegava isso porque aceita qualquer um dos dois arquivos do ciclo dele.

**Mudança no harness.** `scripts/gates.mjs` expande cada violação de ciclo em uma linha G9 por arquivo do ciclo,
todas com o caminho completo do ciclo no detalhe.

**Commit:** `44e289e`.

## I4 — `npm uninstall` reescreveu o lockfile inteiro

**O que aconteceu.** Para tirar o `lodash` sem uso (G10), o agente rodou `npm uninstall lodash` em `api/`.
O diff do `package-lock.json` teve 37 linhas adicionadas e 15 removidas: quase tudo era `"peer": true` e campos
`license` mexidos, e só 7 linhas eram do `lodash`. O agente tentou de novo com o npm 11 e o resultado foi o mesmo.
Com vários agentes em worktrees, cada um gerando esse ruído, o lockfile vira fonte constante de conflito.

**Mudança no harness.** Novo comando `npm run remover-dependencia -- <api|web> <nome>`
(`scripts/remover-dependencia.mjs`). Ele tira a dependência do `package.json` e do lockfile, junto com as
transitivas que ficaram órfãs, sem tocar no resto, e roda `npm ci`. O `AGENTS.md` proíbe `npm uninstall` e manda
usar esse comando. Remover o `axios` do front com ele tirou o pacote e as 26 transitivas, sem nenhuma outra linha alterada.

**Commit:** `a422363` (script). A regra no AGENTS.md entrou em `5c2f071`.
