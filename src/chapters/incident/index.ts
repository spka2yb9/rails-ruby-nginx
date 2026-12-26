import type { ChapterLoaders } from '../../desk'

export const incidentLoaders: ChapterLoaders = {
  85: () => import('./Response').then((m) => m.Response),
  86: () => import('./Server').then((m) => m.Server),
  87: () => import('./Restore').then((m) => m.Restore),
  88: () => import('./Repair').then((m) => m.Repair),
  89: () => import('./Leak').then((m) => m.Leak),
  90: () => import('./Postmortem').then((m) => m.Postmortem),
}
