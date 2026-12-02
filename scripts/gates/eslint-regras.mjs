// Regras do Balcão aplicadas pelo ESLint. O nome de cada regra é o ID do gate (balcao/G5, balcao/R1...),
// e é assim que scripts/gates.mjs sabe qual ID imprimir. O "onde vale" de cada regra fica em eslint.config.mjs.

// Cria uma regra a partir de seletores AST (esquery): cada seletor que casar vira uma violação.
function porSeletores(seletores) {
  return {
    meta: { type: 'problem', schema: [] },
    create(context) {
      return Object.fromEntries(
        Object.entries(seletores).map(([seletor, mensagem]) => [seletor, (node) => context.report({ node, message: mensagem })]),
      )
    },
  }
}


const MSG_G5_API = 'G5: process.env só pode ser lido em api/src/config/. Exponha o valor pelo módulo de config.'
const MSG_G5_WEB = 'G5: import.meta.env só pode ser lido em web/src/config/. Exponha o valor pelo módulo de config.'

const G5 = porSeletores({
  // process.env, process['env'], globalThis.process.env, require('process').env
  [`MemberExpression[object.name='process'][property.name='env'][computed=false]`]: MSG_G5_API,
  [`MemberExpression[object.name='process'][property.value='env']`]: MSG_G5_API,
  [`MemberExpression[object.property.name='process'][property.name='env']`]: MSG_G5_API,
  [`MemberExpression[object.callee.name='require'][object.arguments.0.value=/^(node:)?process$/][property.name='env']`]: MSG_G5_API,
  // const { env } = process  /  import { env } from 'node:process'
  [`VariableDeclarator[init.name='process'] > ObjectPattern > Property[key.name='env']`]: MSG_G5_API,
  [`VariableDeclarator[init.property.name='process'] > ObjectPattern > Property[key.name='env']`]: MSG_G5_API,
  [`ImportDeclaration[source.value=/^(node:)?process$/] > ImportSpecifier[imported.name='env']`]: MSG_G5_API,
  // import.meta.env, import.meta['env'], const { env } = import.meta
  [`MemberExpression[object.type='MetaProperty'][property.name='env'][computed=false]`]: MSG_G5_WEB,
  [`MemberExpression[object.type='MetaProperty'][property.value='env']`]: MSG_G5_WEB,
  [`VariableDeclarator[init.type='MetaProperty'] > ObjectPattern > Property[key.name='env']`]: MSG_G5_WEB,
})

// R1: endereço fixo trava a segunda cópia (porta, host, pasta). Endereços só em config/.
const ENDERECO = '/(localhost|127\\.0\\.0\\.1|0\\.0\\.0\\.0|https?:\\/\\/|\\/tmp\\/)/i'
const MSG_R1 = 'R1: endereço fixo (host, URL, porta ou /tmp) fora de config/. Leia o valor da configuração da cópia.'
const R1 = porSeletores({
  [`Literal[value=${ENDERECO}]`]: MSG_R1,
  [`TemplateElement[value.raw=${ENDERECO}]`]: MSG_R1,
  [`Literal[value=4000]`]: MSG_R1,
  [`Literal[value=5173]`]: MSG_R1,
  [`Literal[value=5432]`]: MSG_R1,
  [`Literal[value=/^(4000|5173|5432)$/]`]: MSG_R1,
})

// R2 fica no dependency-cruiser (é regra de import).

// R3: scripts de banco rodam a cada subida; criar sem checar duplica dados ou quebra na 2ª vez.
const MSG_R3 = 'R3: a seed roda em toda subida e precisa ser idempotente. Use upsert (com chave única ou id fixo), não create/createMany.'
const R3 = porSeletores({
  [`CallExpression[callee.property.name=/^(create|createMany|createManyAndReturn)$/]`]: MSG_R3,
  [`CallExpression[callee.property.value=/^(create|createMany|createManyAndReturn)$/]`]: MSG_R3,
  [`CallExpression[callee.property.name=/^\\$(executeRaw|executeRawUnsafe)$/]`]: MSG_R3,
  [`TaggedTemplateExpression[tag.property.name=/^\\$executeRaw$/]`]: MSG_R3,
})

// R4: o corpo de erro {error, message} e o status saem só de api/src/http/errors.ts.
const MSG_R4 = 'R4: resposta de erro montada fora do handler. Lance HttpError (ou chame next(err)) e deixe api/src/http/errors.ts responder.'
const R4 = porSeletores({
  [`CallExpression[callee.property.name='status'][arguments.0.value>=400]`]: MSG_R4,
  [`CallExpression[callee.property.name='sendStatus'][arguments.0.value>=400]`]: MSG_R4,
  [`AssignmentExpression[left.property.name='statusCode'][right.value>=400]`]: MSG_R4,
  [`CallExpression[callee.property.name=/^(json|send)$/] > ObjectExpression.arguments > Property[key.name='error']`]: MSG_R4,
})

export default {
  meta: { name: 'balcao' },
  rules: { G5, R1, R3, R4 },
}
