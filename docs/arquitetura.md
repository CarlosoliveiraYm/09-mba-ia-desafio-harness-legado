# Arquitetura da API

```
main.ts ──────────────┐                       jobs/triage-worker.ts
                      ▼                                │
              composition/index.ts  ◄──────────────────┘
     (config + repositories + integrations + services)
                      │ services prontos
                      ▼
http/app.ts ─► http/routes/* ─► services/* ─► repositories/* ─► Prisma/Postgres
                 │                  │
                 │                  └─► integrations/ai-client (fake ou openai)
                 └─► http/errors.ts (DomainError/HttpError → status + { error, message })
```

| Pasta | Responsabilidade | Pode importar |
|---|---|---|
| `config/` | Lê e valida `process.env` (zod). Único lugar com `process.env`. | `zod` |
| `domain/` | Tipos e regras puras (`Ticket`, `CurrentUser`, `DomainError`, `formatTicketRef`). | nada da API |
| `repositories/` | Acesso ao banco via Prisma. Exporta interface + instância. | `domain/`, Prisma |
| `integrations/` | Cliente de IA (`createAiClient`), configurado por injeção. Único com `openai`. | `domain/`, `openai` |
| `services/` | Regras de negócio. Recebem repositories e integrações no construtor; lançam `DomainError`. | `domain/`, tipos de `repositories/` e `integrations/` |
| `http/` | Express: rotas, middlewares, tradução de erro. Recebe services prontos. | `services/`, `domain/` |
| `composition/` | Monta tudo a partir de `config/`. | todas as camadas |
| `jobs/` | Worker de triagem (processo separado). | `composition/` |

## Fluxo de uma rota

`POST /api/tickets/:id/assign` → `routes/tickets.ts` (pega o usuário com `currentUser(req)`) →
`TicketService.assign` (regras de papel e transição, lança `DomainError('forbidden' | 'invalid_transition')`) →
`ticketRepository.update` → `notifyAssignee`. Se der erro, `http/errors.ts` responde 403/409 com
`{ error, message }`.

## Erros

| `DomainError.code` | Status |
|---|---|
| `unauthorized`, `invalid_credentials` | 401 |
| `forbidden` | 403 |
| `not_found` | 404 |
| `invalid_transition`, `email_taken` | 409 |
| `file_too_large` | 413 |
| `unsupported_type` | 415 |
| `validation_error` | 422 |

Erros que só existem em HTTP (token ausente, papel errado, banco fora no health) usam `HttpError` dentro de
`http/`. A tabela tem teste em `api/src/http/errors.test.ts`.

## Front

`web/src/config/env.ts` expõe `API_URL` (de `VITE_API_URL`). Os tipos do contrato (`Ticket`, `TicketCategory`...)
são declarados em `web/src/api/tickets.ts`: o front não importa nada de `api/`.
