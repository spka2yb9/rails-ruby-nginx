import type { ChapterLoaders } from '../../desk'

export const leadLoaders: ChapterLoaders = {
  91: () => import('./Report').then((m) => m.Report),
  92: () => import('./Tenants').then((m) => m.Tenants),
  95: () => import('./Boundaries').then((m) => m.Boundaries),
  96: () => import('./Upgrade').then((m) => m.Upgrade),
  98: () => import('./Plan').then((m) => m.Plan),
  99: () => import('./Review').then((m) => m.Review),
  102: () => import('./Waitlist').then((m) => m.Waitlist),
  104: () => import('./Domains').then((m) => m.Domains),
}
