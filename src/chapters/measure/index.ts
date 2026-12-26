import type { ChapterLoaders } from '../../desk'

export const measureLoaders: ChapterLoaders = {
  77: () => import('./Goals').then((m) => m.Goals),
  78: () => import('./Spans').then((m) => m.Spans),
  79: () => import('./Associations').then((m) => m.Associations),
  80: () => import('./Indexes').then((m) => m.Indexes),
  82: () => import('./Stale').then((m) => m.Stale),
  84: () => import('./Load').then((m) => m.Load),
}
