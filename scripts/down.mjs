// Derruba tudo o que `npm run up` iniciou NESTA cópia: API, worker, front e o Postgres dela.
// Uso: npm run down            (mantém os dados do banco)
//      npm run down -- --limpar (apaga também o volume do banco e os anexos)
import fs from 'node:fs'
import { PROJETO, ROOT, UPLOADS_DIR, compose, encerrarGrupo, lerEstado, salvarEstado, versaoNodeOk } from './lib/copia.mjs'

versaoNodeOk()
const limpar = process.argv.includes('--limpar')
const estado = lerEstado()

for (const [nome, pid] of Object.entries(estado.pids ?? {})) {
  const parou = await encerrarGrupo(pid)
  console.log(`${nome.padEnd(7)} ${parou ? `encerrado (pid ${pid})` : 'não estava rodando'}`)
}
estado.pids = {}
salvarEstado(estado)

try {
  compose(['down', ...(limpar ? ['-v'] : [])])
  console.log(`postgres projeto ${PROJETO} derrubado${limpar ? ' (volume apagado)' : ''}`)
} catch (err) {
  console.error(err.message)
  process.exit(1)
}

if (limpar) fs.rmSync(UPLOADS_DIR, { recursive: true, force: true })
console.log(`\nCópia ${ROOT} derrubada. Outras cópias não foram tocadas.`)
