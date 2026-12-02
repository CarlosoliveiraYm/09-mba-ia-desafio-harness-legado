import { z } from 'zod'

// Único ponto da API que lê process.env (regra G5). `npm run up` gera api/.env com os valores desta cópia.
// Endereços (porta, origem do front, pasta de anexos) não têm default: um padrão fixo faria duas cópias
// dividirem porta ou anexos em silêncio (docs/incidentes.md, I5).
const vazioComoAusente = (v: unknown) => (v === '' ? undefined : v)

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.preprocess(vazioComoAusente, z.coerce.number().int().positive()),
  CORS_ORIGIN: z.string().min(1),
  JWT_SECRET: z.preprocess(vazioComoAusente, z.string().default('dev-secret')),
  AI_MODE: z.preprocess(vazioComoAusente, z.string().default('fake')),
  OPENAI_API_KEY: z.string().optional(),
  UPLOAD_DIR: z.preprocess(vazioComoAusente, z.string().min(1)),
  TRIAGE_INTERVAL_MS: z.preprocess(vazioComoAusente, z.coerce.number().default(2000)),
})

export const env = schema.parse(process.env)
