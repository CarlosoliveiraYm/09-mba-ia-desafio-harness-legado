// Regras de import do Balcão (G4, G6, G7, G8, G9 e R2). O "name" de cada regra é o ID que
// `npm run gates` imprime. tsPreCompilationDeps: true faz os imports só de tipo (import type) contarem.
const PRISMA = '(^|/)node_modules/(@prisma/client|\\.prisma)/|^@prisma/client|^\\.prisma/'

module.exports = {
  forbidden: [
    {
      name: 'G4',
      comment: 'A camada HTTP não fala com o banco: nada de @prisma/client nem de api/src/repositories/. Use um service.',
      severity: 'error',
      from: { path: '^api/src/http/' },
      to: { path: `^api/src/repositories/|${PRISMA}` },
    },
    {
      name: 'G6',
      comment: 'Services não conhecem HTTP: nada de express, multer ou api/src/http/ (nem import type). Use tipos e erros de api/src/domain/.',
      severity: 'error',
      from: { path: '^api/src/services/' },
      to: {
        path: '^api/src/http/|(^|/)node_modules/(@types/)?(express|express-serve-static-core|multer)/|^(express|express-serve-static-core|multer)$',
      },
    },
    {
      name: 'G7',
      comment: 'O pacote openai só é importado em api/src/integrations/.',
      severity: 'error',
      from: { pathNot: '^api/src/integrations/' },
      to: { path: '(^|/)node_modules/openai/|^openai(/|$)' },
    },
    {
      name: 'G8',
      comment: 'O front não importa nada de api/ (nem tipos). Declare o tipo em web/src/.',
      severity: 'error',
      from: { path: '^web/' },
      to: { path: '^api/' },
    },
    {
      name: 'G9',
      comment: 'Nenhum import circular em api/src/ nem em web/src/.',
      severity: 'error',
      from: { path: '^(api|web)/src/' },
      to: { circular: true },
    },
    {
      name: 'R2',
      comment: 'O worker (api/src/jobs/) usa services; não abre PrismaClient nem importa repositories. A montagem fica em api/src/composition/.',
      severity: 'error',
      from: { path: '^api/src/jobs/' },
      to: { path: `^api/src/repositories/|${PRISMA}` },
    },
  ],
  options: {
    tsPreCompilationDeps: true,
    // Só doNotFollow. NÃO use `exclude` com node_modules: ele apaga as dependências de pacotes npm antes das
    // regras e desliga G6 (express/multer), G7 (openai) e R2 (@prisma/client) sem aviso (docs/incidentes.md, I1).
    // Mexeu aqui? Rode `bash kit-gates/verificar.sh . "npm run gates"`.
    doNotFollow: { path: 'node_modules' },
    moduleSystems: ['es6', 'cjs', 'tsd'],
    enhancedResolveOptions: {
      extensions: ['.ts', '.tsx', '.d.ts', '.mts', '.cts', '.js', '.mjs', '.cjs', '.json'],
      conditionNames: ['import', 'require', 'node', 'types', 'default'],
      mainFields: ['types', 'typings', 'module', 'main'],
    },
  },
}
