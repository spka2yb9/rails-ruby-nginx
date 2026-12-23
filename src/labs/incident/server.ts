import disk from '../../../examples/full_disk/records.json'
import same from '../../../examples/same_error/records.json'
import stale from '../../../examples/old_server/records.json'
import type { Command } from '../../components/Lab'
import { momentOf } from './timeline'

export { disk, same, stale }
const pick = <T extends string>(values: readonly (readonly [T, string])[]) => values.map(([value, label]) => ({ value, label }))

/* 第1節 容量とログの確認。値は架空で、コマンドの出力の形は実物に合わせた。 */
export type Host = 'app02' | 'app01'
export const hosts = pick<Host>([
  ['app02', 'app02（転送先から外した）'],
  ['app01', 'app01（受付を続けている）'],
])
/** /srv の容量と、置いてあるファイルの大きさ（MB） */
export const total = 5120
export const kept = { releases: 1433, bundle: 907, public: 188, other: 74 }
/** production.log、production.log.1、.2 … の大きさ（MB） */
export const logs: Record<Host, number[]> = {
  app02: [246, 391, 383, 178, ...Array<number>(11).fill(120)],
  app01: [60, ...Array<number>(14).fill(120)],
}
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
export const logSize = (host: Host) => sum(logs[host])
export const usedMb = (host: Host) => Math.min(total, sum(Object.values(kept)) + logSize(host))
/** デバッグログが混ざった4つのファイルを保存し、空にした後の使用率 */
export const clearedPercent = () => Math.ceil((100 * (total - sum(logs.app02.slice(0, 4)))) / total)
/** du や df の -h と同じように、小数第1位に切り上げる。 */
export const size = (mb: number) => (mb < 1024 ? `${mb}M` : `${(Math.ceil((mb / 1024) * 10) / 10).toFixed(1)}G`)
const pad = (text: string, width: number) => text.padStart(width)

const listing = (host: Host) =>
  [
    `total ${size(logSize(host))}`,
    ...logs[host].slice(0, 5).map((mb, i) => {
      const time = i ? `Jul ${pad(String(11 - i), 2)} 00:00` : host === 'app02' ? 'Jul 10 11:52' : 'Jul 10 12:26'
      return `-rw-r--r-- 1 deploy deploy ${size(mb)} ${time} production.log${i ? '.' + i : ''}`
    }),
  ].join('\n')
const free = (host: Host) => (host === 'app02' ? '20K' : size(total - usedMb(host)))
const failed = momentOf('full').at
const cpu = { app02: ['0.04, 0.22, 0.61', ' 0.7', '98.9'], app01: ['0.38, 0.41, 0.72', ' 9.6', '87.4'] }

export const consoleOf = (host: Host): Command[] => {
  const full = host === 'app02'
  return [
    {
      cmd: 'top -b -n 1 | head -n 8',
      output: `top - 12:26:08 up 64 days,  3:12,  1 user,  load average: ${cpu[host][0]}
Tasks: 118 total,   1 running, 117 sleeping,   0 stopped,   0 zombie
%Cpu(s): ${cpu[host][1]} us,  0.8 sy,  0.0 ni, ${cpu[host][2]} id,  0.0 wa,  0.0 hi,  0.1 si,  0.0 st
MiB Mem :   3895.1 total,    412.6 free,   1508.3 used,   1974.2 buff/cache
MiB Swap:      0.0 total,      0.0 free,      0.0 used.   2142.7 avail Mem

    PID USER      PR  NI    VIRT    RES    SHR S  %CPU  %MEM     TIME+ COMMAND
   2431 deploy    20   0  892164 331520  14208 S   0.7   8.3  41:12.66 ruby`,
      note: `top は、CPUやメモリを使っているプロセスを表示します。-b -n 1 を付けると、1回だけ表示して終わります。%Cpu(s) の id は、CPUが何もしていない時間の割合です。${cpu[host][2]}%なので、CPUには余裕があります。`,
    },
    {
      cmd: 'free -m',
      output: `               total        used        free      shared  buff/cache   available
Mem:            3895        1508         412          12        1974        2142
Swap:              0           0           0`,
      note: 'free は、メモリの使用量を表示します。-m を付けるとMB単位になります。free の列は412MBですが、新しく使える量を表すのは available です。2,142MBあるので、メモリも足りています。',
    },
    {
      cmd: 'ss -ltn',
      output: `State  Recv-Q Send-Q  Local Address:Port  Peer Address:Port
LISTEN 0      1024        127.0.0.1:9292       0.0.0.0:*
LISTEN 0      511           0.0.0.0:80         0.0.0.0:*
LISTEN 0      4096          0.0.0.0:22         0.0.0.0:*`,
      note: 'Pumaは9292番、Nginxは80番ポートで待ち受けています。Recv-Q は0なので、受け取られていない接続はありません。',
    },
    {
      cmd: 'grep Started /srv/events/shared/log/production.log | tail -n 1',
      output: full
        ? `[3e8a07d1] Started GET "/events/12" for 203.0.113.24 at 2027-07-10 ${failed}:07 +0900`
        : '[c04b9f26] Started GET "/reservations/5117" for 203.0.113.41 at 2027-07-10 12:25:58 +0900',
      note: full
        ? '最後の記録は11時52分です。12時以降にレスポンスを返したリクエストが、1件も残っていません。'
        : '12時25分の記録があります。リクエストを処理するたびに、ログが書かれています。',
    },
    {
      cmd: 'journalctl -u puma.service --since 11:50 --no-pager | tail -n 2',
      output: full
        ? `Jul 10 12:20:41 app02 env[2417]: log writing failed. No space left on device @ rb_sys_fail_on_write - /srv/events/shared/log/production.log
Jul 10 12:20:41 app02 env[2417]: log writing failed. No space left on device @ rb_sys_fail_on_write - /srv/events/shared/log/production.log`
        : '-- No entries --',
      note: full
        ? '--since 11:50 を付けて、11時50分以降の記録に絞りました。No space left on device は、書き込み先のディスクに空き容量がないことを表すエラーです。'
        : 'この時間帯に、Pumaは警告を出力していません。',
    },
    {
      cmd: 'df -h / /srv',
      output: `Filesystem      Size  Used Avail Use% Mounted on
/dev/nvme0n1p1   30G   11G   20G  36% /
/dev/nvme1n1    ${size(total)}  ${size(usedMb(host))} ${pad(free(host), 5)} ${pad(String(Math.ceil((100 * usedMb(host)) / total)), 3)}% /srv`,
      note: full
        ? 'df は、ディスクごとの使用量を表示します。-h を付けると、GBなどの読みやすい単位になります。/srv の使用率は100%で、/ には20GBの空きがあります。'
        : '/srv の使用率は85%です。app02より少ないものの、余裕は多くありません。',
    },
    {
      cmd: 'df -i /srv',
      output: `Filesystem      Inodes IUsed  IFree IUse% Mounted on
/dev/nvme1n1    327680 48213 279467   15% /srv`,
      note: '-i を付けると、容量の代わりにinodeの数を表示します。inodeは、ファイルごとの情報を保存するデータです。使用率は15%なので、余裕があります。',
    },
    {
      cmd: 'du -h --max-depth=1 /srv/events/shared | sort -h',
      output: [
        ['8.0K', '/config'],
        [full ? '12K' : '64K', '/tmp'],
        [size(kept.public), '/public'],
        [size(kept.bundle), '/bundle'],
        [size(logSize(host)), '/log'],
        [size(kept.public + kept.bundle + logSize(host)), ''],
      ]
        .map(([n, name]) => `${n}\t/srv/events/shared${name}`)
        .join('\n'),
      note: `du は、ディレクトリごとの使用量を表示します。--max-depth=1 は1つ下のディレクトリまでに絞る指定で、sort -h は小さい順に並べます。log が${size(logSize(host))}Bで、いちばん多く使っています。`,
    },
    {
      cmd: 'ls -lht /srv/events/shared/log | head -n 6',
      output: listing(host),
      note: full
        ? '-t を付けて、更新した時刻の新しい順に並べました。.1 が7月9日分、.2 が7月8日分です。どちらも、7月6日分の .4 より3倍以上大きくなっています。'
        : '.1 から .4 まで、どの日のログも120MBです。',
    },
  ]
}
/** 1日分のログの大きさ */
export const logRows = () =>
  ['7月6日', '7月7日', '7月8日', '7月9日', '7月10日の途中まで'].map((day, i) => [day, ...(['app01', 'app02'] as const).map((h) => `${logs[h][4 - i]}MB`)])
export const resourceRows = () => [
  ['CPU', 'top', `${cpu.app02[2]}%が未使用`],
  ['メモリ', 'free -m', 'あと2,142MBを使える'],
  ['待ち受けているポート', 'ss -ltn', 'PumaとNginxが待ち受けている'],
  ['ディスクの容量', 'df -h', '/srv の使用率が100%'],
  ['inodeの数', 'df -i', '使用率は15%'],
]
/** 完了画面だけが500になることを、実際のRailsで確認した結果 */
export const requestRows = () =>
  Object.entries(disk.full.before).map(([name, before]) => [
    name,
    { 'GET /up': '起動の確認。DBも調べない', 'GET /events/12': '募集ページ。DBから読む', 'POST /events/12/reservations': '申し込み。別のサーバーのDBに書く', 'GET /reservations/:id': '完了画面。地図の画像をファイルに保存する' }[
      name
    ]!,
    String(before),
    String(disk.full.after[name as keyof typeof disk.full.after]),
  ])

/* 第2節 ログの保全と復旧 */
export type Fix = keyof typeof disk.actions
export const fixes = pick<Fix>([
  ['restart', 'Pumaを再起動'],
  ['rm', 'ログを削除'],
  ['truncate', 'ログを空にする'],
  ['copy', '保存してから空にする'],
])
export const fixTexts: Record<Fix, string> = {
  restart: '空き容量は増えないので、完了画面は500のままです。',
  rm: 'ファイルを削除しても、使用率は下がりません。Pumaが削除したファイルを開いたままだからです。',
  truncate: '完了画面は表示できました。ただし、原因を調べるためのログは失われました。',
  copy: '完了画面を表示でき、別のディスクに調査用のログも残りました。',
}
interface Seen {
  used: string
  up: number
  page: number
}
export function fixRows(fix: Fix) {
  const run = disk.actions[fix] as { first: Seen; second: Seen; third?: Seen; open_deleted: string[]; kept: boolean }
  const states: [string, Seen][] = [['操作の前', run.first], ['操作の後', run.second], ...(run.third ? [['Pumaも再起動した後', run.third] as [string, Seen]] : [])]
  return {
    ok: run.second.page === 200 && run.kept,
    rows: states.map(([name, s]) => {
      const log = run.kept || name === '操作の前' ? '残っている' : name === '操作の後' && run.open_deleted.length ? 'Pumaが開いている間だけ残る' : '失われた'
      return [name, s.used, String(s.page), log]
    }),
    deleted: run.open_deleted,
  }
}

/** 1回のリクエストで増えたログの量 */
export const levelRows = () =>
  (['/events/12', '/reservations/:id'] as const).map((path) => [`GET ${path}`, ...(['info', 'debug'] as const).map((l) => `${disk.levels[l].bytes[path].toLocaleString('ja-JP')}バイト`)])

/* 第3節 同じ500の別の原因 */
export type Cause = keyof typeof same
export const causes = pick<Cause>([
  ['disk', '例1'],
  ['permission', '例2'],
  ['files', '例3'],
  ['name', '例4'],
  ['refused', '例5'],
  ['certificate', '例6'],
])
export const checks = pick<Cause>([
  ['disk', '空き容量'],
  ['permission', '権限'],
  ['files', '開いているファイル'],
  ['name', '名前解決'],
  ['refused', '接続'],
  ['certificate', '証明書'],
])
export const causeNames: Record<Cause, string> = {
  disk: 'ディスクの空き容量がない',
  permission: '保存先のディレクトリに書き込む権限がない',
  files: '開けるファイルの数を使い切った',
  name: '接続先のホスト名が間違っている',
  refused: '接続先のサーバーが待ち受けていない',
  certificate: '接続先の証明書の期限が切れている',
}
/** コマンドの出力から、異常があるかと、出力の読み方を決める。 */
export function readCheck(cause: Cause, check: Cause): { ok: boolean; text: string } {
  const { output, exit } = same[cause].checks[check]
  const opened = Number(output.split('\n')[0])
  switch (check) {
    case 'disk':
      return output.includes('100%') ? { ok: false, text: 'Avail が0です。新しい内容を書き込めません。' } : { ok: true, text: '空きがあります。' }
    case 'permission':
      return output.startsWith('drwx') ? { ok: true, text: '所有者の deploy に w があるので、ファイルを作れます。' } : { ok: false, text: '所有者の deploy に w がなく、ファイルを作れません。' }
    case 'files':
      return opened > 1000
        ? { ok: false, text: `${opened}個を開いていて、上限の1024に達しかけています。新しい接続を作れません。` }
        : { ok: true, text: `開いているのは${opened}個で、上限の1024まで余裕があります。` }
    case 'name':
      return exit ? { ok: false, text: `何も表示されず、終了ステータスは${exit}です。IPアドレスが見つかりません。` } : { ok: true, text: 'ホスト名からIPアドレスを取得できます。' }
    case 'refused':
      return exit === 0
        ? { ok: true, text: '接続でき、200が返ります。' }
        : {
            ok: false,
            text: {
              6: 'curl の (6) は、ホスト名のIPアドレスが見つからなかったことを表します。接続までは進んでいません。',
              7: 'curl の (7) は、接続できなかったことを表します。IPアドレスは分かりましたが、443番ポートで待ち受けているサーバーがありません。',
              60: 'curl の (60) は、接続した相手の証明書を確認できなかったことを表します。理由は、証明書の期限切れです。',
            }[exit as 6 | 7 | 60],
          }
    default:
      return exit
        ? { ok: false, text: '接続できないので、証明書を取得できません。' }
        : output.includes('Jul  9')
          ? { ok: false, text: '有効期限はGMTで7月9日15時です。日本時間の7月10日0時に切れています。' }
          : { ok: true, text: '有効期限はGMTで9月30日15時です。期限内です。' }
  }
}
export const matrix = () =>
  causes.map(({ value, label }) => ({ value, label, name: causeNames[value], cells: checks.map((c) => readCheck(value, c.value).ok), restarted: same[value].restarted }))

/* 第4節 古いレスポンス */
export type Case = keyof typeof stale
export const cases = pick<Case>([
  ['current', '例1'],
  ['worker', '例2'],
  ['cache', '例3'],
  ['env', '例4'],
])
export type Step = keyof (typeof stale)['current']
export const steps = pick<Step>([
  ['none', 'まだ操作しない'],
  ['phased', 'phased restart'],
  ['restart', '停止して起動し直す'],
  ['clear', 'Nginxのキャッシュを空にする'],
  ['deploy', 'v9をデプロイする'],
])
const versions: Record<string, string> = { '20270707100000': 'v8', '20270709100000': 'v9' }
const mapUrl = 'https://maps.example.net'
export function staleRows(kase: Case, step: Step) {
  const s = stale[kase][step]
  const page = (p: { release: string; closes: string; map: string }) => `${versions[p.release]}　締め切り ${p.closes}　地図 ${p.map.replace('https://', '')}`
  const fresh = (p: { release: string; map: string }) => versions[p.release] === 'v9' && p.map === mapUrl
  const url = (line: string) => line.replace(/^MAP_SERVICE_URL=/, '')
  const workers = s.workers.map((w) => versions[w])
  return [
    ['current のリンク先', versions[s.current], versions[s.current] === 'v9'],
    ['ワーカーが動いているリリース', workers.join('、'), workers.every((w) => w === 'v9')],
    ['環境変数のファイル', url(s.file), url(s.file) === mapUrl],
    ['Pumaのプロセスの環境変数', url(s.process), url(s.process) === mapUrl],
    ['Pumaのレスポンス（9292番）', page(s.puma), fresh(s.puma)],
    ['Nginxのレスポンス（80番）', `${page(s.nginx)}　X-Cache-Status ${s.nginx.cache}`, fresh(s.nginx)],
  ] as const
}
export const isFresh = (kase: Case, step: Step) => staleRows(kase, step).at(-1)![2]
const caseNames: Record<Case, string> = {
  current: 'current のリンク先がv8のまま',
  worker: 'デプロイした後に再起動していない',
  cache: 'Nginxがキャッシュに保存したページを返す',
  env: 'Pumaのプロセスに前の環境変数が残っている',
}
/** 例ごとに、新しい内容が表示された操作 */
export const freshRows = () =>
  cases.map(({ value, label }) => [
    label,
    caseNames[value],
    steps
      .filter((s) => isFresh(value, s.value))
      .map((s) => s.label)
      .join('、'),
  ])

/* 第5節 自動化と停止条件 */
export type Scene = keyof typeof disk.scripts
export const scenes = pick<Scene>([
  ['full', '保存先に空きがある'],
  ['low', '使用率が低い'],
  ['same', '保存先も /srv'],
  ['small', '保存先が容量不足'],
  ['other', 'ログ以外が容量を使っている'],
])
export type Script = 'clear_log' | 'save_log'
export function scriptRow(scene: Scene, script: Script) {
  const r = disk.scripts[scene][script]
  return [`${r.before} → ${r.after}`, r.cleared ? '空にした' : '変更なし', r.kept ? '残っている' : '失われた', String(r.exit)]
}
/** 実行したコマンドと、表示されたメッセージ */
export const said = (scene: Scene, script: Script) => ({
  command: `bash ${script}.sh ${scene === 'same' ? '/srv/backup' : '/mnt/logs'}`,
  output: disk.scripts[scene][script].said,
})
export function sceneResult(scene: Scene): { ok: boolean; text: string } {
  const { clear_log: plain, save_log: safe } = disk.scripts[scene]
  if (!plain.kept) return { ok: false, text: 'clear_log.sh は保存に失敗したのにログを空にし、調査用のログを失いました。save_log.sh はログを変更せずに中止しました。' }
  if (plain.cleared && !safe.cleared) return { ok: false, text: 'clear_log.sh は、空き容量が足りているのにログを空にしました。save_log.sh は何も変更していません。' }
  if (safe.exit) return { ok: false, text: `ログを空にしても、使用率は${safe.after}です。save_log.sh だけが終了ステータス${safe.exit}を返しました。` }
  return { ok: true, text: 'どちらのスクリプトもログを保存し、/srv の空き容量を増やしました。' }
}
