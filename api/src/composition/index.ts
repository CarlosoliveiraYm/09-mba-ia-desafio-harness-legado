// Raiz de composição: o único lugar que junta configuração, repositories, integrações e services.
// A API (main.ts) e o worker (jobs/triage-worker.ts) partem daqui; http/ e jobs/ só enxergam services.
import { env } from '../config/env'
import { createAiClient } from '../integrations/ai-client'
import { attachmentRepository } from '../repositories/attachment-repository'
import { healthRepository } from '../repositories/health-repository'
import { replyRepository } from '../repositories/reply-repository'
import { statsRepository } from '../repositories/stats-repository'
import { ticketRepository } from '../repositories/ticket-repository'
import { userRepository } from '../repositories/user-repository'
import { AttachmentService } from '../services/attachment-service'
import { AuthService } from '../services/auth-service'
import { HealthService } from '../services/health-service'
import { StatsService } from '../services/stats-service'
import { SuggestionService } from '../services/suggestion-service'
import { TicketService } from '../services/ticket-service'
import { TokenService } from '../services/token-service'
import { TriageService } from '../services/triage-service'

const aiClient = () => createAiClient({ mode: env.AI_MODE, apiKey: env.OPENAI_API_KEY })

export function createApiServices() {
  const tickets = new TicketService(ticketRepository, replyRepository)
  return {
    auth: new AuthService(userRepository),
    tokens: new TokenService(env.JWT_SECRET),
    tickets,
    attachments: new AttachmentService(attachmentRepository, tickets, env.UPLOAD_DIR),
    suggestions: new SuggestionService(tickets, userRepository, aiClient()),
    stats: new StatsService(statsRepository),
    health: new HealthService(healthRepository),
  }
}

export function createTriageService() {
  return new TriageService(ticketRepository, aiClient())
}

export const runtimeConfig = {
  port: env.PORT,
  corsOrigin: env.CORS_ORIGIN,
  triageIntervalMs: env.TRIAGE_INTERVAL_MS,
}
