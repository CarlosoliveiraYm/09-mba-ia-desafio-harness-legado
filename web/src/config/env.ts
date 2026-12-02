// Único ponto do front que lê import.meta.env (regra G5). `npm run up` grava VITE_API_URL em web/.env.local
// apontando para a API desta cópia.
export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000'
