import { Router } from 'express'
import type { StatsService } from '../../services/stats-service'
import { asyncHandler } from '../errors'
import type { AuthMiddleware } from '../middlewares/auth'

export function statsRoutes(stats: StatsService, { requireAuth, requireRole }: AuthMiddleware) {
  const router = Router()

  router.get(
    '/',
    requireAuth,
    requireRole('admin'),
    asyncHandler(async (_req, res) => {
      res.json(await stats.summary())
    }),
  )

  return router
}
