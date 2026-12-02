// Erros de regra de negócio. Não conhecem HTTP: api/src/http/errors.ts traduz cada código em status.
export type DomainErrorCode =
  | 'unauthorized'
  | 'invalid_credentials'
  | 'forbidden'
  | 'not_found'
  | 'validation_error'
  | 'invalid_transition'
  | 'email_taken'
  | 'file_too_large'
  | 'unsupported_type'

export class DomainError extends Error {
  constructor(
    public readonly code: DomainErrorCode,
    message: string,
  ) {
    super(message)
  }
}
