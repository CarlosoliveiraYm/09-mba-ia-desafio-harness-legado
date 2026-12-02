// ESLint do Balcão: G2 (lint) e as regras de código G5, R1, R3 e R4 (plugin local "balcao").
// Rodado por `npm run gates` sobre api/ e web/. Comentários de supressão não têm efeito (noInlineConfig).
import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'
import balcao from './scripts/gates/eslint-regras.mjs'

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**'] },
  {
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'error' },
  },

  // G2: lint em todo api/ e web/
  {
    files: ['api/**/*.{ts,mts,cts}', 'web/**/*.{ts,tsx,mts}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    plugins: { balcao },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { args: 'after-used', argsIgnorePattern: '^_', caughtErrors: 'all', ignoreRestSiblings: false },
      ],
      '@typescript-eslint/ban-ts-comment': 'error',
      'no-console': 'off',
    },
  },
  {
    files: ['web/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
    },
  },

  // G5 + R1: env e endereços só nas pastas de config (a exceção que define a regra)
  {
    files: ['api/src/**/*.{ts,mts,cts}', 'web/src/**/*.{ts,tsx}'],
    ignores: ['api/src/config/**', 'web/src/config/**'],
    rules: { 'balcao/G5': 'error', 'balcao/R1': 'error' },
  },

  // R3: seed e scripts do Prisma idempotentes
  {
    files: ['api/prisma/**/*.{ts,mts,cts}'],
    rules: { 'balcao/R3': 'error' },
  },

  // R4: erro HTTP só pelo handler central (api/src/http/errors.ts é a exceção que define a regra)
  {
    files: ['api/src/http/**/*.ts'],
    ignores: ['api/src/http/errors.ts'],
    rules: { 'balcao/R4': 'error' },
  },
)
