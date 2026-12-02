import { z } from 'zod'

// Único ponto da API que lê process.env (regra G5). Os defaults mantêm o comportamento de uma cópia isolada;
// `npm run up` gera api/.env com os valores da cópia.
const vazioComoAusente = (v: unknown) => (v === '' ? undefined : v)

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.preprocess(vazioComoAusente, z.coerce.number().int().positive().default(4000)),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  JWT_SECRET: z.preprocess(vazioComoAusente, z.string().default('dev-secret')),
  AI_MODE: z.preprocess(vazioComoAusente, z.string().default('fake')),
  OPENAI_API_KEY: z.string().optional(),
  UPLOAD_DIR: z.preprocess(vazioComoAusente, z.string().default('/tmp/balcao/uploads')),
  TRIAGE_INTERVAL_MS: z.preprocess(vazioComoAusente, z.coerce.number().default(2000)),
})

export const env = schema.parse(process.env)
