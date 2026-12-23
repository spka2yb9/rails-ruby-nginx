import type { ChapterLoaders } from '../../desk'

export const leadLoaders: ChapterLoaders = {
  71: () => import('./Report').then((m) => m.Report),
  72: () => import('./Tenants').then((m) => m.Tenants),
  73: () => import('./Boundaries').then((m) => m.Boundaries),
  74: () => import('./Upgrade').then((m) => m.Upgrade),
  75: () => import('./Plan').then((m) => m.Plan),
  76: () => import('./Review').then((m) => m.Review),
  77: () => import('./Waitlist').then((m) => m.Waitlist),
  78: () => import('./Domains').then((m) => m.Domains),
}
