// Gates do Balcão: roda TODAS as verificações (sem parar na primeira falha) e termina com a lista de
// violações, uma por linha: "<ID> <arquivo> — <detalhe>". Sai com 1 se houver qualquer violação.
//
//   npm run gates               tudo: G1..G10 e R1..R4
//   npm run gates -- --quick    só tipo, lint e imports (tsc, eslint, dependency-cruiser): usado no pre-commit
//
// Ferramenta que quebra (config errada, crash) vira violação: gate que não roda não pode passar.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { ROOT, versaoNodeOk } from './lib/copia.mjs'

versaoNodeOk()
const rapido = process.argv.includes('--quick')
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'balcao-gates-'))
const rel = (arq) => path.relative(ROOT, path.resolve(ROOT, arq)).split(path.sep).join('/')

function bin(dir, pacote, nome) {
  const pkgDir = path.join(ROOT, dir, 'node_modules', pacote)
  const pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'))
  const b = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin[nome ?? pacote]
  return path.join(pkgDir, b)
}

function executar(args, cwd = ROOT) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, args, { cwd, env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' } })
    let out = ''
    p.stdout.on('data', (d) => (out += d))
    p.stderr.on('data', (d) => (out += d))
    p.on('close', (code) => resolve({ code, out }))
    p.on('error', (err) => resolve({ code: 1, out: String(err) }))
  })
}

const resumo = (texto) => texto.trim().split('\n').slice(0, 3).join(' | ').slice(0, 300)

// --- verificações -------------------------------------------------------------
// Cada uma devolve [{ id, arquivo, detalhe }].

async function tsc(pasta) {
  const { code, out } = await executar([bin(pasta, 'typescript', 'tsc'), '--noEmit', '-p', `${pasta}/tsconfig.json`, '--pretty', 'false'])
  const v = []
  for (const linha of out.split('\n')) {
    const m = linha.match(/^(.+?)\((\d+),\d+\): error (TS\d+): (.*)$/)
    if (m) v.push({ id: 'G1', arquivo: rel(m[1]), detalhe: `linha ${m[2]}: ${m[3]} ${m[4]}` })
  }
  if (code !== 0 && v.length === 0) v.push({ id: 'G1', arquivo: `${pasta}/tsconfig.json`, detalhe: `tsc falhou: ${resumo(out)}` })
  return v
}

async function eslint() {
  const saida = path.join(tmp, 'eslint.json')
  const { code, out } = await executar([bin('.', 'eslint'), 'api', 'web', '--format', 'json', '--output-file', saida])
  const v = []
  let lido = null
  try {
    lido = JSON.parse(fs.readFileSync(saida, 'utf8'))
  } catch {
    /* sem relatório: a ferramenta quebrou */
  }
  for (const arq of lido ?? []) {
    for (const m of arq.messages) {
      const regra = m.ruleId ?? ''
      const id = regra.startsWith('balcao/') ? regra.slice('balcao/'.length) : 'G2'
      v.push({ id, arquivo: rel(arq.filePath), detalhe: `linha ${m.line ?? '?'}: ${regra ? `[${regra}] ` : ''}${m.message}` })
    }
  }
  if (!lido || (code !== 0 && v.length === 0)) {
    v.push({ id: 'G2', arquivo: 'eslint.config.mjs', detalhe: `eslint falhou: ${resumo(out)}` })
  }
  return v
}

async function vitest() {
  const saida = path.join(tmp, 'vitest.json')
  const { code, out } = await executar([bin('api', 'vitest'), 'run', '--reporter=json', `--outputFile=${saida}`], path.join(ROOT, 'api'))
  const v = []
  let lido = null
  try {
    lido = JSON.parse(fs.readFileSync(saida, 'utf8'))
  } catch {
    /* vitest não gerou relatório */
  }
  for (const r of lido?.testResults ?? []) {
    if (r.status === 'passed') continue
    const falhos = (r.assertionResults ?? []).filter((a) => a.status === 'failed').map((a) => a.title)
    v.push({ id: 'G3', arquivo: rel(r.name), detalhe: falhos.length ? `falhou: ${falhos.join('; ').slice(0, 200)}` : resumo(r.message ?? 'falhou') })
  }
  if (!lido || (code !== 0 && v.length === 0)) v.push({ id: 'G3', arquivo: 'api/vitest.config.mts', detalhe: `vitest falhou: ${resumo(out)}` })
  return v
}

async function depcruise() {
  const saida = path.join(tmp, 'depcruise.json')
  const { out } = await executar([
    bin('.', 'dependency-cruiser', 'depcruise'),
    'api/src',
    'web',
    '--config',
    '.dependency-cruiser.cjs',
    '--output-type',
    'json',
    '--output-to',
    saida,
  ])
  let lido = null
  try {
    lido = JSON.parse(fs.readFileSync(saida, 'utf8'))
  } catch {
    return [{ id: 'G4', arquivo: '.dependency-cruiser.cjs', detalhe: `dependency-cruiser falhou: ${resumo(out)}` }]
  }
  return lido.summary.violations.flatMap((x) => {
    if (!x.cycle) return [{ id: x.rule.name, arquivo: rel(x.from), detalhe: `importa ${rel(x.to)}` }]
    // Ciclo: uma linha para cada arquivo que participa dele.
    const membros = [...new Set([x.from, ...x.cycle.map((c) => c.name ?? c)])]
    const detalhe = `ciclo: ${[...membros, membros[0]].join(' -> ')}`
    return membros.map((m) => ({ id: x.rule.name, arquivo: rel(m), detalhe }))
  })
}

async function knip() {
  const { out } = await executar([bin('.', 'knip'), '--reporter', 'json', '--no-progress'])
  let lido = null
  try {
    lido = JSON.parse(out.slice(out.indexOf('{')))
  } catch {
    return [{ id: 'G10', arquivo: 'knip.json', detalhe: `knip falhou: ${resumo(out)}` }]
  }
  const v = []
  const tipos = {
    files: 'arquivo sem uso',
    exports: 'export sem uso',
    types: 'tipo exportado sem uso',
    enumMembers: 'membro de enum sem uso',
    duplicates: 'export duplicado',
    nsExports: 'export sem uso',
    nsTypes: 'tipo exportado sem uso',
    classMembers: 'membro sem uso',
    dependencies: 'dependência sem uso',
    devDependencies: 'devDependency sem uso',
    optionalPeerDependencies: 'peerDependency sem uso',
    unlisted: 'dependência não declarada',
    binaries: 'binário não declarado',
    unresolved: 'import não resolvido',
  }
  for (const issue of lido.issues ?? []) {
    for (const [tipo, rotulo] of Object.entries(tipos)) {
      for (const item of issue[tipo] ?? []) {
        const nome = Array.isArray(item) ? item.map((i) => i.name).join(', ') : item.name
        const arquivo = rel(issue.file)
        v.push({ id: 'G10', arquivo, detalhe: tipo === 'files' ? rotulo : `${nome} (${rotulo})` })
      }
    }
  }
  return [...v, ...tagsQueEscondem()]
}

// O knip sempre ignora exports marcados com @public, @beta ou @alias no JSDoc, sem opção para desligar.
// Na prática é um comentário de supressão do G10, então a tag em api/src ou web/src já é violação.
function tagsQueEscondem() {
  const v = []
  const varrer = (dir) => {
    for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const arq = `${dir}/${e.name}`
      if (e.isDirectory()) varrer(arq)
      else if (/\.(ts|tsx|mts|cts)$/.test(e.name)) {
        const texto = fs.readFileSync(path.join(ROOT, arq), 'utf8')
        for (const bloco of texto.match(/\/\*\*[\s\S]*?\*\//g) ?? []) {
          const tag = bloco.match(/@(public|beta|alias)\b/)
          if (tag) v.push({ id: 'G10', arquivo: arq, detalhe: `tag @${tag[1]} no JSDoc esconde export sem uso do knip` })
        }
      }
    }
  }
  for (const dir of ['api/src', 'web/src']) varrer(dir)
  return v
}

// --- execução -----------------------------------------------------------------

const verificacoes = [
  ['G1 tipos (tsc api)', () => tsc('api')],
  ['G1 tipos (tsc web)', () => tsc('web')],
  ['G2 G5 R1 R3 R4 lint (eslint)', eslint],
  ['G4 G6 G7 G8 G9 R2 imports (dependency-cruiser)', depcruise],
  ...(rapido
    ? []
    : [
        ['G3 testes unitários (vitest)', vitest],
        ['G10 código morto (knip)', knip],
      ]),
]

console.log(`Gates do Balcão${rapido ? ' (rápido: tipo, lint e imports)' : ''}\n`)
const inicio = Date.now()
const resultados = await Promise.all(
  verificacoes.map(async ([nome, fn]) => {
    const t = Date.now()
    let v
    try {
      v = await fn()
    } catch (err) {
      v = [{ id: nome.split(' ')[0], arquivo: 'scripts/gates.mjs', detalhe: `verificação quebrou: ${err.message}` }]
    }
    console.log(`${v.length ? '✗' : '✓'} ${nome.padEnd(48)} ${v.length ? `${v.length} violação(ões)` : 'ok'}  (${((Date.now() - t) / 1000).toFixed(1)}s)`)
    return v
  }),
)
fs.rmSync(tmp, { recursive: true, force: true })

const ordemId = (id) => (id[0] === 'G' ? 0 : 100) + Number(id.slice(1))
const linhas = [...new Set(resultados.flat().map((v) => `${v.id} ${v.arquivo} — ${v.detalhe}`))].sort((a, b) => {
  const [ia, ib] = [a.split(' ')[0], b.split(' ')[0]]
  return ordemId(ia) - ordemId(ib) || a.localeCompare(b)
})

const tempo = ((Date.now() - inicio) / 1000).toFixed(1)
if (linhas.length === 0) {
  console.log(`\nGates OK: nenhuma violação (${tempo}s).`)
  process.exit(0)
}
console.log(`\nViolações (${linhas.length}) — regras e como corrigir: docs/gates.md\n`)
console.log(linhas.join('\n'))
process.exit(1)
