import type { ChapterLoaders } from '../../desk'

export const measureLoaders: ChapterLoaders = {
  59: () => import('./Goals').then((m) => m.Goals),
  60: () => import('./Spans').then((m) => m.Spans),
  61: () => import('./Associations').then((m) => m.Associations),
  62: () => import('./Indexes').then((m) => m.Indexes),
  63: () => import('./Stale').then((m) => m.Stale),
  64: () => import('./Load').then((m) => m.Load),
}
