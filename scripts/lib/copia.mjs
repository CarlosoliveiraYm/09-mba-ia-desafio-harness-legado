// Identidade e estado de uma cópia (clone ou worktree) do Balcão.
// Cada cópia tem seu slug, seu projeto docker compose, suas portas e sua pasta .balcao/.
import { spawnSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
export const ESTADO_DIR = path.join(ROOT, '.balcao')
export const LOGS_DIR = path.join(ESTADO_DIR, 'logs')
export const UPLOADS_DIR = path.join(ESTADO_DIR, 'uploads')
const ESTADO_ARQ = path.join(ESTADO_DIR, 'state.json')

const nomePasta = path
  .basename(ROOT)
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .slice(0, 30)
const hash = createHash('sha1').update(ROOT).digest('hex').slice(0, 6)
export const SLUG = `${nomePasta || 'copia'}-${hash}`
export const PROJETO = `balcao-${SLUG}`

export function versaoNodeOk(minimo = 22) {
  const major = Number(process.versions.node.split('.')[0])
  if (major < minimo) {
    console.error(`Node ${process.versions.node} detectado; o Balcão exige Node >= ${minimo}. Rode \`nvm use\` (ver .nvmrc).`)
    process.exit(1)
  }
}

export function lerEstado() {
  try {
    return JSON.parse(fs.readFileSync(ESTADO_ARQ, 'utf8'))
  } catch {
    return {}
  }
}

export function salvarEstado(estado) {
  fs.mkdirSync(ESTADO_DIR, { recursive: true })
  fs.writeFileSync(ESTADO_ARQ, JSON.stringify(estado, null, 2) + '\n')
}

export function segredoNovo() {
  return randomBytes(24).toString('hex')
}

// Roda um comando e aborta com a saída dele se falhar.
export function rodar(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', ...opts })
  if (r.status !== 0) {
    const saida = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim()
    throw new Error(`falhou: ${cmd} ${args.join(' ')}${r.error ? `\n${r.error.message}` : ''}\n${saida}`)
  }
  return (r.stdout ?? '').trim()
}

export function compose(args, env = {}) {
  return rodar('docker', ['compose', '-p', PROJETO, '--project-directory', ROOT, '-f', path.join(ROOT, 'docker-compose.yml'), ...args], {
    env: { ...process.env, ...env },
  })
}

// Porta livre em IPv4 e IPv6 (o Vite pode escutar só em ::1).
function livreEm(port, host) {
  return new Promise((resolve) => {
    const s = net.createServer()
    s.once('error', (err) => resolve(!['EADDRINUSE', 'EACCES'].includes(err.code)))
    s.listen({ port, host, exclusive: true }, () => s.close(() => resolve(true)))
  })
}

export async function portaLivre(port) {
  return (await livreEm(port, '0.0.0.0')) && (await livreEm(port, '::'))
}

export async function escolherPorta(preferida, inicio, usadas = []) {
  if (preferida && !usadas.includes(preferida) && (await portaLivre(preferida))) return preferida
  for (let p = inicio; p < inicio + 200; p++) {
    if (!usadas.includes(p) && (await portaLivre(p))) return p
  }
  throw new Error(`nenhuma porta livre a partir de ${inicio}`)
}

// --- processos ---------------------------------------------------------------

function vivo(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

// Só considera "nosso" o processo cuja linha de comando cita esta cópia.
export function processoDaCopia(pid) {
  if (!pid || !vivo(pid)) return false
  const r = spawnSync('ps', ['-o', 'command=', '-p', String(pid)], { encoding: 'utf8' })
  return r.status === 0 && r.stdout.includes(ROOT + path.sep)
}

export async function encerrarGrupo(pid) {
  if (!processoDaCopia(pid)) return false
  const sinal = (s) => {
    try {
      process.kill(-pid, s)
    } catch {
      try {
        process.kill(pid, s)
      } catch {
        /* já saiu */
      }
    }
  }
  sinal('SIGTERM')
  for (let i = 0; i < 50 && vivo(pid); i++) await esperar(100)
  if (vivo(pid)) sinal('SIGKILL')
  return true
}

export function esperar(ms) {
  return new Promise((r) => setTimeout(r, ms))
}
