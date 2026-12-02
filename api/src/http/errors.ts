import type { NextFunction, Request, RequestHandler, Response } from 'express'
import { DomainError, type DomainErrorCode } from '../domain/errors'

// Único lugar que monta resposta de erro HTTP (regra R4): corpo { error, message }.
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message)
  }
}

const STATUS_POR_CODIGO: Record<DomainErrorCode, number> = {
  unauthorized: 401,
  invalid_credentials: 401,
  forbidden: 403,
  not_found: 404,
  validation_error: 422,
  invalid_transition: 409,
  email_taken: 409,
  file_too_large: 413,
  unsupported_type: 415,
}

export function asyncHandler(fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler {
  return (req, res, next) => {
    fn(req, res, next).catch(next)
  }
}

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ error: 'not_found', message: 'Rota não encontrada' })
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.code, message: err.message })
  }
  if (err instanceof DomainError) {
    return res.status(STATUS_POR_CODIGO[err.code]).json({ error: err.code, message: err.message })
  }
  const info = (err ?? {}) as { name?: unknown; type?: unknown; message?: unknown }
  if (info.name === 'MulterError') {
    return res.status(422).json({ error: 'validation_error', message: info.message })
  }
  if (info.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'bad_request', message: 'JSON inválido' })
  }
  console.log('erro inesperado', err)
  res.status(500).json({ error: 'internal_error', message: 'Erro interno' })
}
