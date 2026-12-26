import data from '../../../examples/server_update/records.json'

export const restarts = [
  { value: 'default', label: '自動で再起動する（デフォルト）' },
  { value: 'kept', label: 'NginxとPumaを対象から外す' },
] as const
export type Restart = (typeof restarts)[number]['value']

const moments = [
  { value: 'before', label: '更新する前' },
  { value: 'upgraded', label: '更新した後' },
  { value: 'restarted', label: 'NginxとPumaを再起動した後' },
  { value: 'rebooted', label: 'サーバーを再起動した後' },
] as const
export type Moment = (typeof moments)[number]['value']
/** デフォルトの設定では、更新した後までを記録した。 */
export const momentsOf = (restart: Restart) => (restart === 'default' ? moments.slice(0, 2) : moments)

interface State {
  puma: { pid: number; started: number }
  packages: Record<string, string>
  files: string[]
  kernel: string
  reboot: string[]
  needrestart: string[]
}
interface Scene {
  seconds: number
  requests: Record<string, number>
  failed: { from: number; to: number } | null
  states: Partial<Record<Moment, State>>
}
const scenes: Record<Restart, Scene> = data.scenes

export function pickUpdate(restart: Restart, moment: Moment) {
  const scene = scenes[restart]
  const state = scene.states[moment]!
  const files = state.files.filter((f) => /lib(ssl|crypto)/.test(f))
  const stale = files.some((f) => f.endsWith(' (deleted)'))
  const openssl = state.packages.libssl3t64
  const kernel = state.packages['linux-image-virtual'].replace(/\.\d+$/, '')
  const running = state.kernel.replace('-generic', '')
  return {
    seconds: scene.seconds,
    failed: scene.failed,
    /** 失敗したリクエストの数 */
    lost: Object.entries(scene.requests).reduce((n, [status, count]) => (status === '200' ? n : n + count), 0),
    refused: scene.requests['502'] ?? 0,
    files,
    rows: [
      { name: 'OpenSSL', installed: openssl, used: stale ? scene.states.before!.packages.libssl3t64 : openssl, fit: !stale },
      { name: 'カーネル', installed: kernel, used: running, fit: kernel === running },
    ],
    /** 予約サービスに関係する行だけにした needrestart -b の出力 */
    needrestart: state.needrestart.filter((l) => /KCUR|KEXP|: (nginx|puma)\.service$/.test(l)),
  }
}

export function describeUpdate(restart: Restart, moment: Moment): [string, 'good' | 'bad'] {
  const { lost, failed } = pickUpdate(restart, moment)
  if (moment === 'before') return ['どちらも、インストールされたバージョンが使われています。', 'good']
  if (moment === 'restarted') return ['OpenSSLの修正が反映されました。カーネルは前のバージョンのままです。', 'bad']
  if (moment === 'rebooted') return ['OpenSSLとカーネルの両方に修正が反映されました。', 'good']
  return failed
    ? [`OpenSSLの修正は反映されましたが、再起動の間に${lost}件のリクエストが失敗しました。`, 'bad']
    : ['リクエストはすべて成功しましたが、Pumaには修正が反映されていません。', 'bad']
}
