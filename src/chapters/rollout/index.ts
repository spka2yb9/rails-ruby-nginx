import type { ChapterLoaders } from '../../desk'

export const rolloutLoaders: ChapterLoaders = {
  54: () => import('../Deploy').then((m) => m.default),
  55: () => import('./Cutover').then((m) => m.Cutover),
  56: () => import('./Columns').then((m) => m.Columns),
  57: () => import('./Fleet').then((m) => m.Fleet),
  58: () => import('./Aftermath').then((m) => m.Aftermath),
}
