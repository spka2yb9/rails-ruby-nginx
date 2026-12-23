import type { ChapterLoaders } from '../../desk'

export const waitingLoaders: ChapterLoaders = {
  47: () => import('./Route').then((m) => m.Route),
  48: () => import('./Forward').then((m) => m.Forward),
  49: () => import('./Gateway').then((m) => m.Gateway),
  50: () => import('./Threads').then((m) => m.Threads),
  51: () => import('./Preload').then((m) => m.Preload),
  52: () => import('./Pool').then((m) => m.Pool),
  53: () => import('./Status').then((m) => m.Status),
}
