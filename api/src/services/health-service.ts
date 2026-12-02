import type { HealthRepository } from '../repositories/health-repository'

export class HealthService {
  constructor(private health: HealthRepository) {}

  // Lança o erro do banco se ele não responder; quem chama decide como reportar.
  async check() {
    await this.health.ping()
    return { status: 'ok', db: 'ok' }
  }
}
