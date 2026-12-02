// Sobe o Balcão inteiro NESTA cópia: Postgres próprio, migrations, seed, API, worker e front.
// Idempotente: rodar de novo sem derrubar reinicia os processos desta cópia e mantém portas e dados.
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import {
  LOGS_DIR,
  PROJETO,
  ROOT,
  UPLOADS_DIR,
  compose,
  encerrarGrupo,
  escolherPorta,
  esperar,
  lerEstado,
  rodar,
  salvarEstado,
  segredoNovo,
  versaoNodeOk,
} from './lib/copia.mjs'

versaoNodeOk()
const API = path.join(ROOT, 'api')
const WEB = path.join(ROOT, 'web')
const passo = (msg) => console.log(`\n▸ ${msg}`)

try {
  rodar('docker', ['compose', 'version'])
} catch {
  console.error('Docker com `docker compose` é obrigatório e não respondeu.')
  process.exit(1)
}

const estado = lerEstado()

// 1. Processos antigos desta cópia saem antes de escolher portas (re-subida sem derrubar).
passo('encerrando processos anteriores desta cópia')
for (const pid of Object.values(estado.pids ?? {})) await encerrarGrupo(pid)
estado.pids = {}

// 2. Portas: reaproveita as da cópia se ainda livres; senão procura outras.
passo('escolhendo portas')
let portaDb = null
try {
  const mapeada = compose(['port', 'db', '5432'])
  portaDb = Number(mapeada.split(':').pop()) || null
} catch {
  /* container desta cópia não está no ar */
}
portaDb ??= await escolherPorta(estado.portas?.db, 5432)
const portaApi = await escolherPorta(estado.portas?.api, 4000, [portaDb])
const portaWeb = await escolherPorta(estado.portas?.web, 5173, [portaDb, portaApi])
estado.portas = { api: portaApi, web: portaWeb, db: portaDb }
estado.jwtSecret ??= segredoNovo()
salvarEstado(estado)

// 3. Configuração gerada para esta cópia.
const urlApi = `http://localhost:${portaApi}`
const urlWeb = `http://localhost:${portaWeb}`
const banco = 'balcao'
const anterior = lerDotenv(path.join(API, '.env'))
const envApi = {
  DATABASE_URL: `postgresql://balcao:balcao@localhost:${portaDb}/${banco}`,
  DATABASE_URL_TEST: `postgresql://balcao:balcao@localhost:${portaDb}/balcao_test`,
  JWT_SECRET: estado.jwtSecret,
  AI_MODE: anterior.AI_MODE || 'fake',
  OPENAI_API_KEY: anterior.OPENAI_API_KEY ?? '',
  UPLOAD_DIR: UPLOADS_DIR,
  PORT: String(portaApi),
  CORS_ORIGIN: urlWeb,
  TRIAGE_INTERVAL_MS: '2000',
}
escreverDotenv(path.join(API, '.env'), envApi)
escreverDotenv(path.join(WEB, '.env.local'), { VITE_API_URL: urlApi })
fs.mkdirSync(UPLOADS_DIR, { recursive: true })
fs.mkdirSync(LOGS_DIR, { recursive: true })

// 4. Postgres desta cópia.
passo(`postgres (projeto ${PROJETO}, porta ${portaDb})`)
compose(['up', '-d', '--wait'], { BALCAO_DB_PORT: String(portaDb) })

// 5. Dependências, respeitando o lockfile.
for (const dir of [ROOT, API, WEB]) instalar(dir)

// 6. Banco: client, migrations e seed (idempotente).
const envProc = { ...process.env, ...envApi }
passo('prisma generate + migrate deploy + seed')
const prisma = path.join(API, 'node_modules', 'prisma', 'build', 'index.js')
const tsx = path.join(API, 'node_modules', 'tsx', 'dist', 'cli.mjs')
rodar(process.execPath, [prisma, 'generate'], { cwd: API, env: envProc })
rodar(process.execPath, [prisma, 'migrate', 'deploy'], { cwd: API, env: envProc })
console.log(rodar(process.execPath, [tsx, '--env-file=.env', 'prisma/seed.ts'], { cwd: API, env: envProc }))

// 7. Processos da cópia, destacados, com log próprio.
passo('subindo API, worker e front')
const vite = path.join(WEB, 'node_modules', 'vite', 'bin', 'vite.js')
estado.pids = {
  api: iniciar('api', [tsx, 'watch', '--env-file=.env', 'src/main.ts'], API, envProc),
  worker: iniciar('worker', [tsx, 'watch', '--env-file=.env', 'src/jobs/triage-worker.ts'], API, envProc),
  web: iniciar('web', [vite, '--port', String(portaWeb), '--strictPort'], WEB, { ...process.env, VITE_API_URL: urlApi }),
}
salvarEstado(estado)

// Hook de pre-commit ativo nesta cópia (e nas worktrees do mesmo repositório).
rodar('git', ['config', 'core.hooksPath', '.githooks'])

await aguardar('API', `${urlApi}/api/health`, 'api')
await aguardar('front', urlWeb, 'web')
await esperar(1000)
if (!fs.readFileSync(path.join(LOGS_DIR, 'worker.log'), 'utf8').includes('worker de triagem rodando')) {
  falhar('worker', 'worker não iniciou')
}

console.log(`
Balcão no ar nesta cópia (${ROOT})
  API      ${urlApi}   (health: ${urlApi}/api/health)
  Front    ${urlWeb}
  Banco    postgresql://balcao:balcao@localhost:${portaDb}/${banco}   (docker compose -p ${PROJETO})
  Anexos   ${UPLOADS_DIR}
  Logs     ${LOGS_DIR}
  IA       ${envApi.AI_MODE}
Derrubar: npm run down`)

// --- auxiliares ---------------------------------------------------------------

function lerDotenv(arq) {
  if (!fs.existsSync(arq)) return {}
  return Object.fromEntries(
    fs
      .readFileSync(arq, 'utf8')
      .split('\n')
      .filter((l) => /^\s*[A-Z_]+=/.test(l))
      .map((l) => {
        const i = l.indexOf('=')
        return [l.slice(0, i).trim(), l.slice(i + 1).trim()]
      }),
  )
}

function escreverDotenv(arq, vars) {
  const corpo = Object.entries(vars).map(([k, v]) => `${k}=${v}`).join('\n')
  fs.writeFileSync(arq, `# Gerado por \`npm run up\` para esta cópia. Edições são sobrescritas na próxima subida.\n${corpo}\n`)
}

function instalar(dir) {
  const lock = path.join(dir, 'package-lock.json')
  if (!fs.existsSync(lock)) return
  const carimbo = path.join(dir, 'node_modules', '.balcao-lock')
  const atual = createHash('sha1').update(fs.readFileSync(lock)).digest('hex')
  if (fs.existsSync(carimbo) && fs.readFileSync(carimbo, 'utf8') === atual) return
  passo(`npm ci em ${path.relative(ROOT, dir) || '.'}`)
  rodar('npm', ['ci', '--no-audit', '--no-fund'], { cwd: dir })
  fs.writeFileSync(carimbo, atual)
}

function iniciar(nome, args, cwd, env) {
  const log = fs.openSync(path.join(LOGS_DIR, `${nome}.log`), 'w')
  const filho = spawn(process.execPath, args, { cwd, env, detached: true, stdio: ['ignore', log, log] })
  filho.unref()
  return filho.pid
}

async function aguardar(rotulo, url, log) {
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(url)).ok) return
    } catch {
      /* ainda subindo */
    }
    await esperar(500)
  }
  falhar(log, `${rotulo} não respondeu em ${url}`)
}

function falhar(log, msg) {
  const arq = path.join(LOGS_DIR, `${log}.log`)
  const cauda = fs.existsSync(arq) ? fs.readFileSync(arq, 'utf8').split('\n').slice(-20).join('\n') : ''
  console.error(`\n✗ ${msg}\n--- ${arq} ---\n${cauda}\nOs processos desta cópia seguem registrados; rode \`npm run down\` para limpar.`)
  process.exit(1)
}
