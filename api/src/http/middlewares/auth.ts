import type { NextFunction, Request, RequestHandler, Response } from 'express'
import type { CurrentUser, Role } from '../../domain/ticket'
import type { TokenService } from '../../services/token-service'
import { HttpError } from '../errors'

declare module 'express-serve-static-core' {
  interface Request {
    user?: CurrentUser
  }
}

// Usuário autenticado da requisição; só chame depois de requireAuth.
export function currentUser(req: Request): CurrentUser {
  if (!req.user) throw new HttpError(401, 'unauthorized', 'Token ausente')
  return req.user
}

export function createAuthMiddleware(tokens: Pick<TokenService, 'verify'>) {
  const requireAuth: RequestHandler = (req, _res, next) => {
    const header = req.headers.authorization
    if (!header || !header.startsWith('Bearer ')) {
      return next(new HttpError(401, 'unauthorized', 'Token ausente'))
    }
    try {
      req.user = tokens.verify(header.slice(7))
    } catch (err) {
      return next(err)
    }
    next()
  }

  function requireRole(...roles: Role[]) {
    return (req: Request, _res: Response, next: NextFunction) => {
      if (!req.user || !roles.includes(req.user.role)) {
        return next(new HttpError(403, 'forbidden', 'Sem permissão'))
      }
      next()
    }
  }

  return { requireAuth, requireRole }
}

export type AuthMiddleware = ReturnType<typeof createAuthMiddleware>
