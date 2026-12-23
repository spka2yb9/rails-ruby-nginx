import records from '../../../examples/status/records.json'
import type { Command } from '../../components/Lab'

export const statusData = records
type Entry = { cmd: string; output: string }
const line = (e: Entry, note: string): Command => ({ cmd: e.cmd, output: e.output, note })

export const accounts = [
  { value: 'deploy', label: 'deploy（デプロイ用）' },
  { value: 'report', label: 'report（集計用）' },
] as const
export type Account = (typeof accounts)[number]['value']
export const permissions = [
  { value: 'default', label: '指定しない' },
  { value: 'narrow', label: '0o600' },
] as const
export type Permission = (typeof permissions)[number]['value']
export function pickPermission(permission: Permission, account: Account) {
  const r = records.permission[permission]
  const refused = permission === 'narrow' && account === 'report'
  return {
    refused,
    commands: [
      line(
        r.ls,
        permission === 'default'
          ? '左端の rw-r--r-- は、deploy 以外のユーザーも読めることを表します。'
          : '左端の rw------- は、deploy だけが読み書きできることを表します。',
      ),
      line(
        account === 'report' ? r['other.cat'] : r.cat,
        refused
          ? '読み取りが拒否されました。'
          : 'PID、コントロールサーバーの接続先、トークンが書かれています。',
      ),
      line(
        refused ? records.permission.narrow['other.stop'] : r.stop,
        refused ? 'トークンを読めないので、停止を指示できません。' : 'Pumaが停止の指示を受け付けました。',
      ),
      line(
        refused ? r.ps : r.after,
        refused ? '3つのプロセスが動き続けています。' : 'Pumaのプロセスがなくなりました。',
      ),
    ],
  }
}

export const controls = [
  { value: 'none', label: 'stateファイルだけ' },
  { value: 'url', label: 'コントロールサーバーだけ' },
  { value: 'both', label: '両方' },
] as const
export type Control = (typeof controls)[number]['value']
export function pickControl(control: Control) {
  const r = records.control[control]
  const notes = {
    none: [
      'stateファイルに書かれたPIDのプロセスがあることだけを確認しました。',
      'コントロールサーバーがないので、値を取得できません。',
    ],
    url: [
      'コントロールサーバーに接続できることだけを確認しました。',
      'トークンが稼働中のPumaのものと一致しません。',
    ],
    both: [
      'コントロールサーバーに接続できることだけを確認しました。',
      '2行目がJSONです。worker_status に、ワーカーごとの値が入っています。',
    ],
  }[control]
  const commands = [line(r.status, notes[0]), line(r.stats, notes[1])]
  if ('jq' in r)
    commands.push(
      line(r.jq, 'JSONから3つの項目を取り出しました。booted_workers は、起動が終わったワーカーの数です。'),
    )
  return { commands, readable: control === 'both' }
}

export const loads = [
  { value: '4', label: '4件' },
  { value: '10', label: '10件' },
  { value: '14', label: '14件' },
] as const
export type Load = (typeof loads)[number]['value']
export const moments = [
  { value: 'soon', label: '送信から0.5秒後' },
  { value: 'later', label: '次の状態が届いた後' },
] as const
export type Moment = (typeof moments)[number]['value']
export function pickLoad(load: Load, moment: Moment) {
  const workers = records.loads[load][moment].map((w) => ({ ...w, working: w.busy_threads - w.backlog }))
  const sum = (key: 'working' | 'backlog' | 'pool_capacity') => workers.reduce((n, w) => n + w[key], 0)
  return { workers, working: sum('working'), waiting: sum('backlog'), free: sum('pool_capacity') }
}

export const cases = [
  { value: 'busy', label: 'サンプル1', active: 'active' },
  { value: 'boot', label: 'サンプル2', active: 'active' },
  { value: 'port', label: 'サンプル3', active: 'active' },
  { value: 'down', label: 'サンプル4', active: 'failed' },
] as const
export type Case = (typeof cases)[number]['value']
export const causes = [
  { value: 'down', label: 'Pumaが停止している' },
  { value: 'port', label: 'ポートが違う' },
  { value: 'boot', label: 'ワーカーが起動できない' },
  { value: 'busy', label: 'スレッドがすべて使用中' },
] as const
export type Cause = (typeof causes)[number]['value']
export function caseCommands(name: Case): Command[] {
  const r = records.cases[name]
  return [
    line(r.ps, 'プロセスがあるか、マスタープロセスとワーカーがそろっているかを確認します。'),
    {
      cmd: 'systemctl is-active puma.service',
      output: cases.find((c) => c.value === name)!.active,
      note: 'systemdが管理しているサービスの状態です。この出力だけは教材用に作成しました。',
    },
    line(
      r.ss,
      '見出しの行と、929 で始まるポートの行を取り出しました。待ち受けているポートと、Recv-Q の数を確認します。',
    ),
    line(
      r.curl,
      '2秒以内にレスポンスが返るかを確認します。curl のエラーの番号が7なら接続の失敗、28ならタイムアウトです。000は、ステータスコードを受け取れなかったことを表します。',
    ),
    line(r.status, 'コントロールサーバーに接続できるかを確認します。'),
    line(
      r.stats,
      name === 'down'
        ? 'pumactl の出力がJSONではないので、jq がエラーになりました。'
        : 'ワーカーごとに、起動が終わったか、空きと待ちがいくつあるかを確認します。jq の -c は、1つのワーカーを1行で表示する指定です。',
    ),
    line(r.log, 'Pumaのログの最後の部分です。'),
  ]
}
/** 記録したコマンドの出力から、判定に使う値を取り出す。 */
export function facts(name: Case) {
  const r = records.cases[name]
  const workers = r.stats.output
    .split('\n')
    .filter((l) => l.startsWith('{'))
    .map((l) => JSON.parse(l) as { booted: boolean; backlog: number | null; pool_capacity: number | null })
  return {
    alive: r.ps.output !== '',
    port: r.ss.output.match(/127\.0\.0\.1:(\d+)/)?.[1],
    queue: Number(r.ss.output.match(/LISTEN (\d+)/)?.[1] ?? 0),
    booted: workers.length > 0 && workers.every((w) => w.booted),
    free: workers.reduce((n, w) => n + (w.pool_capacity ?? 0), 0),
    waiting: workers.reduce((n, w) => n + (w.backlog ?? 0), 0),
  }
}
/** 選んだ原因がコマンドの結果と一致するか。出力の値だけで判定する。 */
export function check(name: Case, cause: Cause): { fits: boolean; why: string } {
  const f = facts(name)
  if (cause === 'down')
    return f.alive
      ? { fits: false, why: 'ps にPumaのマスタープロセスとワーカーがあります。' }
      : {
          fits: true,
          why: 'ps にも ss にもPumaの行がありません。stateファイルは残っていますが、コントロールサーバーには接続できません。',
        }
  if (!f.alive) return { fits: false, why: 'ps にPumaの行がありません。先に、プロセスがない理由を調べます。' }
  if (cause === 'port')
    return f.port === '9292'
      ? { fits: false, why: 'ss を見ると、9292番ポートで待ち受けています。' }
      : { fits: true, why: `Pumaが待ち受けているのは${f.port}番ポートです。9292番ポートには接続できません。` }
  if (cause === 'boot')
    return f.booted
      ? { fits: false, why: 'stats の booted は、どちらのワーカーも true です。' }
      : {
          fits: true,
          why: `booted が false です。マスタープロセスは待ち受けを始めていますが、接続を受け付けるワーカーがなく、${f.queue}件の接続が Recv-Q に残っています。`,
        }
  if (!f.booted)
    return { fits: false, why: 'booted が false です。リクエストを処理するスレッドはまだありません。' }
  return f.free
    ? { fits: false, why: `pool_capacity の合計は${f.free}です。空いているスレッドがあります。` }
    : {
        fits: true,
        why: `pool_capacity はどちらも0で、${f.waiting}件がスレッドの空きを待っています。Pumaは接続を受け付けましたが、処理を始められません。`,
      }
}
