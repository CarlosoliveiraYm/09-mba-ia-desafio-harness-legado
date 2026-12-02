import { Router } from 'express'
import type { HealthService } from '../../services/health-service'
import { asyncHandler, HttpError } from '../errors'

export function healthRoutes(health: HealthService) {
  const router = Router()

  router.get(
    '/',
    asyncHandler(async (_req, res) => {
      try {
        res.json(await health.check())
      } catch (err) {
        console.log('health: banco fora', err)
        throw new HttpError(503, 'db_unavailable', 'Banco de dados não responde')
      }
    }),
  )

  return router
}
