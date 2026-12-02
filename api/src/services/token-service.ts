import jwt from 'jsonwebtoken'
import { DomainError } from '../domain/errors'
import type { CurrentUser, Role } from '../domain/ticket'

export class TokenService {
  constructor(private secret: string) {}

  sign(user: { id: string; role: string }) {
    return jwt.sign({ sub: user.id, role: user.role }, this.secret, { expiresIn: '8h' })
  }

  verify(token: string): CurrentUser {
    try {
      const payload = jwt.verify(token, this.secret)
      if (typeof payload === 'string') throw new Error('payload inesperado')
      return { id: payload.sub as string, role: payload.role as Role }
    } catch {
      throw new DomainError('unauthorized', 'Token inválido')
    }
  }
}
