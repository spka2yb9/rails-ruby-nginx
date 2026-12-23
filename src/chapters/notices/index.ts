import type { ChapterLoaders } from '../../desk'

export const noticesLoaders: ChapterLoaders = {
  42: () => import('./Mail').then((m) => m.ConfirmationMail),
  43: () => import('./Jobs').then((m) => m.MailJobs),
  44: () => import('./Outbox').then((m) => m.MessageOutbox),
  45: () => import('./Idempotency').then((m) => m.ResendSafely),
  46: () => import('./Payment').then((m) => m.PaymentService),
}
