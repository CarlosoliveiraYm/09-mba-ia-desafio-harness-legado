import type { StatsRepository } from '../repositories/stats-repository'

type Contagem = { chave: string | null; total: number }[]

function acumular(base: Record<string, number>, rows: Contagem) {
  const resultado = { ...base }
  for (const row of rows) resultado[row.chave || 'untriaged'] = row.total
  return resultado
}

export class StatsService {
  constructor(private stats: StatsRepository) {}

  async summary() {
    const [statusRows, categoryRows, priorityRows] = await Promise.all([
      this.stats.countByStatus(),
      this.stats.countByCategory(),
      this.stats.countByPriority(),
    ])
    return {
      byStatus: acumular({ open: 0, in_progress: 0, resolved: 0 }, statusRows),
      byCategory: acumular({ billing: 0, technical: 0, account: 0, other: 0, untriaged: 0 }, categoryRows),
      byPriority: acumular({ low: 0, medium: 0, high: 0, urgent: 0, untriaged: 0 }, priorityRows),
    }
  }
}
