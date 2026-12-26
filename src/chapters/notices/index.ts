import type { ChapterLoaders } from '../../desk'

export const noticesLoaders: ChapterLoaders = {
  54: () => import('./Mail').then((m) => m.ConfirmationMail),
  55: () => import('./Jobs').then((m) => m.MailJobs),
  56: () => import('./Outbox').then((m) => m.MessageOutbox),
  57: () => import('./Idempotency').then((m) => m.ResendSafely),
  58: () => import('./Payment').then((m) => m.PaymentService),
}
