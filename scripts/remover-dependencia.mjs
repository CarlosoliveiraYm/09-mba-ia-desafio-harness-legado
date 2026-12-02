// Remove uma dependência de api/ ou web/ sem reescrever o package-lock.json.
//   npm run remover-dependencia -- <api|web> <nome>
// `npm uninstall` (npm 10/11) reescreve metadados do lockfile inteiro ("peer": true, license...), e o diff
// vira conflito entre worktrees. Aqui só saem a dependência e as transitivas que ficaram órfãs; depois
// `npm ci` reinstala respeitando o lockfile.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from './lib/copia.mjs'

const [pasta, nome] = process.argv.slice(2)
if (!['api', 'web'].includes(pasta) || !nome) {
  console.error('uso: npm run remover-dependencia -- <api|web> <nome-da-dependencia>')
  process.exit(2)
}

const dir = path.join(ROOT, pasta)
const ler = (arq) => JSON.parse(fs.readFileSync(path.join(dir, arq), 'utf8'))
const gravar = (arq, dados) => fs.writeFileSync(path.join(dir, arq), JSON.stringify(dados, null, 2) + '\n')

const pkg = ler('package.json')
const lock = ler('package-lock.json')
const pacotes = lock.packages
const declarada = ['dependencies', 'devDependencies'].some((k) => pkg[k]?.[nome])
if (!declarada) {
  console.error(`${nome} não está declarada em ${pasta}/package.json`)
  process.exit(1)
}
for (const k of ['dependencies', 'devDependencies']) {
  delete pkg[k]?.[nome]
  delete pacotes['']?.[k]?.[nome]
}

// Resolução do npm: procura node_modules/<dep> subindo a partir de quem depende.
function resolver(origem, dep) {
  let base = origem
  for (;;) {
    const candidato = `${base ? `${base}/` : ''}node_modules/${dep}`
    if (pacotes[candidato]) return candidato
    if (!base) return null
    const i = base.lastIndexOf('/node_modules/')
    base = i >= 0 ? base.slice(0, i) : ''
  }
}

const alcancados = new Set([''])
const fila = ['']
while (fila.length) {
  const atual = fila.pop()
  const info = pacotes[atual]
  const tipos = ['dependencies', 'optionalDependencies', 'peerDependencies', ...(atual === '' ? ['devDependencies'] : [])]
  for (const tipo of tipos) {
    for (const dep of Object.keys(info[tipo] ?? {})) {
      const alvo = resolver(atual, dep)
      if (alvo && !alcancados.has(alvo)) {
        alcancados.add(alvo)
        fila.push(alvo)
      }
    }
  }
}

const removidos = Object.keys(pacotes).filter((k) => !alcancados.has(k))
for (const k of removidos) delete pacotes[k]
gravar('package.json', pkg)
gravar('package-lock.json', lock)
console.log(`removido de ${pasta}/package-lock.json: ${removidos.join(', ')}`)

const ci = spawnSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: dir, stdio: 'inherit' })
process.exit(ci.status ?? 1)
