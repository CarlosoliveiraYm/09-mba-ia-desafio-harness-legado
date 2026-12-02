import express from 'express'
import cors from 'cors'
import type { AttachmentService } from '../services/attachment-service'
import type { AuthService } from '../services/auth-service'
import type { HealthService } from '../services/health-service'
import type { StatsService } from '../services/stats-service'
import type { SuggestionService } from '../services/suggestion-service'
import type { TicketService } from '../services/ticket-service'
import type { TokenService } from '../services/token-service'
import { errorHandler, notFoundHandler } from './errors'
import { createAuthMiddleware } from './middlewares/auth'
import { attachmentRoutes } from './routes/attachments'
import { authRoutes } from './routes/auth'
import { healthRoutes } from './routes/health'
import { statsRoutes } from './routes/stats'
import { ticketRoutes } from './routes/tickets'

// A camada HTTP recebe services prontos (montados em api/src/composition/) e não fala com o banco.
type AppServices = {
  auth: AuthService
  tokens: TokenService
  tickets: TicketService
  attachments: AttachmentService
  suggestions: SuggestionService
  stats: StatsService
  health: HealthService
}

export function createApp(services: AppServices, options: { corsOrigin: string }) {
  const app = express()
  const authMiddleware = createAuthMiddleware(services.tokens)

  app.use(cors({ origin: options.corsOrigin }))
  app.use(express.json())

  app.use('/api/health', healthRoutes(services.health))
  app.use('/api/auth', authRoutes(services.auth, services.tokens, authMiddleware))
  app.use('/api/tickets', ticketRoutes(services, authMiddleware))
  app.use('/api/attachments', attachmentRoutes(services.attachments, authMiddleware))
  app.use('/api/stats', statsRoutes(services.stats, authMiddleware))

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
