import type { ChapterLoaders } from '../../desk'

export const windowsLoaders: ChapterLoaders = {
  47: () => import('./Intake').then((m) => m.Intake),
  48: () => import('./Roster').then((m) => m.Roster),
  49: () => import('./Api').then((m) => m.Api),
  51: () => import('./Designs').then((m) => m.Designs),
  52: () => import('./Flaky').then((m) => m.Flaky),
}
