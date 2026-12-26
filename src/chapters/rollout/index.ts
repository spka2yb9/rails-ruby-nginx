import type { ChapterLoaders } from '../../desk'

export const rolloutLoaders: ChapterLoaders = {
  68: () => import('../Deploy').then((m) => m.default),
  69: () => import('./Cutover').then((m) => m.Cutover),
  70: () => import('./Columns').then((m) => m.Columns),
  71: () => import('./Fleet').then((m) => m.Fleet),
  72: () => import('./Aftermath').then((m) => m.Aftermath),
}
