import type { NextFunction, Request, Response } from 'express'
import { describe, expect, it } from 'vitest'
import { DomainError, type DomainErrorCode } from '../domain/errors'
import { errorHandler, HttpError } from './errors'

function responder(err: unknown) {
  const resposta = { status: 0, body: undefined as unknown }
  const res = {
    status(code: number) {
      resposta.status = code
      return this
    },
    json(body: unknown) {
      resposta.body = body
      return this
    },
  } as unknown as Response
  errorHandler(err, {} as Request, res, (() => undefined) as NextFunction)
  return resposta
}

describe('errorHandler', () => {
  const casos: [DomainErrorCode, number][] = [
    ['unauthorized', 401],
    ['invalid_credentials', 401],
    ['forbidden', 403],
    ['not_found', 404],
    ['validation_error', 422],
    ['invalid_transition', 409],
    ['email_taken', 409],
    ['file_too_large', 413],
    ['unsupported_type', 415],
  ]

  it.each(casos)('traduz %s para %i com o corpo { error, message }', (code, status) => {
    expect(responder(new DomainError(code, 'msg'))).toEqual({ status, body: { error: code, message: 'msg' } })
  })

  it('mantém o status de HttpError', () => {
    expect(responder(new HttpError(503, 'db_unavailable', 'fora'))).toEqual({
      status: 503,
      body: { error: 'db_unavailable', message: 'fora' },
    })
  })

  it('JSON inválido vira 400 e o resto vira 500', () => {
    expect(responder({ type: 'entity.parse.failed' }).status).toBe(400)
    expect(responder(new Error('x'))).toEqual({ status: 500, body: { error: 'internal_error', message: 'Erro interno' } })
  })
})
