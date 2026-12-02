import type { AiClient } from '../integrations/ai-client'
import type { TicketRepository } from '../repositories/ticket-repository'

const LOTE = 10

export class TriageService {
  constructor(
    private tickets: Pick<TicketRepository, 'findPendingTriage' | 'update'>,
    private ai: Pick<AiClient, 'classifyTicket'>,
  ) {}

  // Classifica os chamados pendentes mais antigos. Falha da IA marca o chamado como "failed".
  async runOnce() {
    const pendentes = await this.tickets.findPendingTriage(LOTE)
    for (const ticket of pendentes) {
      try {
        const result = await this.ai.classifyTicket(ticket)
        await this.tickets.update(ticket.id, { category: result.category, priority: result.priority, triageStatus: 'done' })
        console.log(`chamado ${ticket.id} triado: ${result.category}/${result.priority}`)
      } catch (err) {
        console.log(`falha na triagem do chamado ${ticket.id}: ${err instanceof Error ? err.message : String(err)}`)
        await this.tickets.update(ticket.id, { triageStatus: 'failed' })
      }
    }
  }
}
