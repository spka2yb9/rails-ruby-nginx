import type { ChapterLoaders } from '../desk'
import { added } from '../book'
import { windowsLoaders } from './windows'
import { noticesLoaders } from './notices'
import { waitingLoaders } from './waiting'
import { rolloutLoaders } from './rollout'
import { measureLoaders } from './measure'
import { incidentLoaders } from './incident'
import { leadLoaders } from './lead'

// 画面では開いた章だけを読み込み、検索用の本文を作るときは全章を順に読み込む。
export const chapterLoaders: ChapterLoaders = {
  1: () => import('./start/Pages').then((m) => m.Brief),
  2: () => import('./start/Pages').then((m) => m.Boot),
  3: () => import('./start/Pages').then((m) => m.Request),
  4: () => import('./start/Pages').then((m) => m.View),
  5: () => import('./start/Pages').then((m) => m.Specs),
  6: () => import('./start/Reservations').then((m) => m.EventsTable),
  7: () => import('./start/Reservations').then((m) => m.Model),
  8: () => import('./start/Reservations').then((m) => m.Form),
  9: () => import('./Booking').then((m) => m.Booking),
  10: () => import('./start/Reservations').then((m) => m.Correction),
  11: () => import('./start/Reservations').then((m) => m.Directory),
  13: () => import('./members/Access').then((m) => m.SignIn),
  14: () => import('./members/Access').then((m) => m.Access),
  15: () => import('./members/Deadline').then((m) => m.Deadline),
  16: () => import('./members/Deadline').then((m) => m.Changes),
  17: () => import('./members/Privacy').then((m) => m.Privacy),
  18: () => import('./members/Review').then((m) => m.ReviewChanges),
  20: () => import('./Visit').then((m) => m.Visit),
  21: () => import('./Prepare').then((m) => m.Prepare),
  22: () => import('./Puma').then((m) => m.Puma),
  23: () => import('./Service').then((m) => m.Service),
  24: () => import('./Proxy').then((m) => m.Proxy),
  25: () => import('./Release').then((m) => m.Release),
  26: () => import('./Inspection').then((m) => m.InspectRelease),
  27: () => import('./Reproduce').then((m) => m.Reproduce),
  28: () => import('./Definition').then((m) => m.Definition),
  29: () => import('./Declarations').then((m) => m.Declarations),
  30: () => import('./Loading').then((m) => m.Loading),
  31: () => import('./Arrival').then((m) => m.Arrival),
  32: () => import('./Drawing').then((m) => m.Drawing),
  37: () => import('./Seats').then((m) => m.Seats),
  38: () => import('./Duplicates').then((m) => m.Duplicates),
  39: () => import('./Commit').then((m) => m.Commit),
  40: () => import('./LastSeat').then((m) => m.LastSeat),
  41: () => import('./Locking').then((m) => m.Locking),
  42: () => import('./Deadlock').then((m) => m.Deadlock),
  ...windowsLoaders,
  ...noticesLoaders,
  ...waitingLoaders,
  ...rolloutLoaders,
  ...measureLoaders,
  ...incidentLoaders,
  ...leadLoaders,
  ...Object.fromEntries(added.map((c) => [c.id, c.load])),
}
