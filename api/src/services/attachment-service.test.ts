import os from 'os'
import path from 'path'
import { describe, expect, it } from 'vitest'
import { DomainError } from '../domain/errors'
import type { AttachmentRecord, CurrentUser, Ticket } from '../domain/ticket'
import type { AttachmentRepository } from '../repositories/attachment-repository'
import { AttachmentService, type UploadedFile } from './attachment-service'

const ticket = { id: 't1', customerId: 'c1' } as Ticket

const fakeTickets = {
  getById: async (user: CurrentUser, id: string) => {
    if (id !== ticket.id || (user.role === 'customer' && user.id !== ticket.customerId)) {
      throw new DomainError('not_found', 'Chamado não encontrado')
    }
    return ticket
  },
}

const fakeAttachments: AttachmentRepository = {
  create: async (data) => ({ id: 'att1', createdAt: new Date(), ...data }) as AttachmentRecord,
  findById: async () => null,
}

const cliente: CurrentUser = { id: 'c1', role: 'customer' }
const arquivo = (over: Partial<UploadedFile>): UploadedFile => ({
  size: 10,
  mimetype: 'text/plain',
  originalname: 'a.txt',
  buffer: Buffer.from(''),
  ...over,
})

describe('AttachmentService', () => {
  const service = new AttachmentService(fakeAttachments, fakeTickets, path.join(os.tmpdir(), 'balcao-test-uploads'))

  it('exige arquivo', async () => {
    await expect(service.upload(cliente, 't1', undefined)).rejects.toMatchObject({ code: 'validation_error' })
  })

  it('recusa arquivo maior que 5 MB', async () => {
    await expect(service.upload(cliente, 't1', arquivo({ size: 5 * 1024 * 1024 + 1 }))).rejects.toMatchObject({
      code: 'file_too_large',
    })
  })

  it('recusa tipo não suportado', async () => {
    await expect(service.upload(cliente, 't1', arquivo({ mimetype: 'image/gif', originalname: 'a.gif' }))).rejects.toMatchObject({
      code: 'unsupported_type',
    })
  })

  it('não deixa outro cliente enviar', async () => {
    await expect(service.upload({ id: 'c2', role: 'customer' }, 't1', arquivo({}))).rejects.toMatchObject({ code: 'not_found' })
  })
})
