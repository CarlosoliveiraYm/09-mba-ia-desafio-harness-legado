import { prisma } from './prisma'

type Contagem = { chave: string | null; total: number }[]

export interface StatsRepository {
  countByStatus(): Promise<Contagem>
  countByCategory(): Promise<Contagem>
  countByPriority(): Promise<Contagem>
}

class PrismaStatsRepository implements StatsRepository {
  async countByStatus() {
    const rows = await prisma.ticket.groupBy({ by: ['status'], _count: { _all: true } })
    return rows.map((r) => ({ chave: r.status, total: r._count._all }))
  }

  async countByCategory() {
    const rows = await prisma.ticket.groupBy({ by: ['category'], _count: { _all: true } })
    return rows.map((r) => ({ chave: r.category, total: r._count._all }))
  }

  async countByPriority() {
    const rows = await prisma.ticket.groupBy({ by: ['priority'], _count: { _all: true } })
    return rows.map((r) => ({ chave: r.priority, total: r._count._all }))
  }
}

export const statsRepository = new PrismaStatsRepository()
