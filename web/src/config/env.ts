// Único ponto do front que lê import.meta.env (regra G5). `npm run up` grava VITE_API_URL em web/.env.local
// apontando para a API desta cópia. Sem fallback: um endereço padrão faria o front de uma cópia falar em
// silêncio com a API de outra.
const apiUrl: string | undefined = import.meta.env.VITE_API_URL

if (!apiUrl) {
  throw new Error('VITE_API_URL não definida: rode `npm run up` para gerar web/.env.local desta cópia.')
}

export const API_URL: string = apiUrl
