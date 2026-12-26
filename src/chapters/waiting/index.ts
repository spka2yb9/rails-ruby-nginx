import type { ChapterLoaders } from '../../desk'

export const waitingLoaders: ChapterLoaders = {
  61: () => import('./Route').then((m) => m.Route),
  62: () => import('./Forward').then((m) => m.Forward),
  63: () => import('./Gateway').then((m) => m.Gateway),
  64: () => import('./Threads').then((m) => m.Threads),
  65: () => import('./Preload').then((m) => m.Preload),
  66: () => import('./Pool').then((m) => m.Pool),
  67: () => import('./Status').then((m) => m.Status),
}
