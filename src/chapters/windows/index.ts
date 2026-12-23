import type { ChapterLoaders } from '../../desk'

export const windowsLoaders: ChapterLoaders = {
  37: () => import('./Intake').then((m) => m.Intake),
  38: () => import('./Roster').then((m) => m.Roster),
  39: () => import('./Api').then((m) => m.Api),
  40: () => import('./Designs').then((m) => m.Designs),
  41: () => import('./Flaky').then((m) => m.Flaky),
}
