import type { ChapterLoaders } from '../../desk'

export const incidentLoaders: ChapterLoaders = {
  65: () => import('./Response').then((m) => m.Response),
  66: () => import('./Server').then((m) => m.Server),
  67: () => import('./Restore').then((m) => m.Restore),
  68: () => import('./Repair').then((m) => m.Repair),
  69: () => import('./Leak').then((m) => m.Leak),
  70: () => import('./Postmortem').then((m) => m.Postmortem),
}
