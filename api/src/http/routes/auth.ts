import { Router } from 'express'
import type { AuthService } from '../../services/auth-service'
import type { TokenService } from '../../services/token-service'
import { asyncHandler } from '../errors'
import { currentUser, type AuthMiddleware } from '../middlewares/auth'

export function authRoutes(auth: AuthService, tokens: TokenService, { requireAuth }: AuthMiddleware) {
  const router = Router()

  router.post(
    '/register',
    asyncHandler(async (req, res) => {
      res.status(201).json(await auth.register(req.body))
    }),
  )

  router.post(
    '/login',
    asyncHandler(async (req, res) => {
      const user = await auth.login(req.body)
      res.json({ token: tokens.sign(user), user })
    }),
  )

  router.get(
    '/me',
    requireAuth,
    asyncHandler(async (req, res) => {
      res.json(await auth.getMe(currentUser(req).id))
    }),
  )

  return router
}
