import type { VisitEntry } from './visit'
import { request } from './pumaGuide'

export const unit = 'puma.service'
export const unitFile = '/etc/systemd/system/' + unit
export const commands = {
  cat: 'systemctl cat puma.service',
  status: 'systemctl status puma.service --no-pager',
  journal: 'journalctl -u puma.service -n 6 --no-pager',
  paths: 'ls -ld /srv/event /srv/events',
  current: 'systemctl show puma.service -p NeedDaemonReload',
  directory: 'systemctl show puma.service -p WorkingDirectory',
  reload: 'sudo systemctl daemon-reload',
  start: 'sudo systemctl start puma.service',
  stop: 'sudo systemctl stop puma.service',
  policy: 'systemctl show puma.service -p Restart',
  count: 'systemctl show puma.service -p NRestarts',
  curl: request(7),
}
export type ServiceAction = 'fix' | 'retry' | 'fail'
export interface ServiceState {
  file: { cwd: string; retry: string }
  loaded: { cwd: string; retry: string }
  status: 'failed' | 'active' | 'inactive'
  pid?: number
  previous?: number
  restarts: number
  action?: ServiceAction
}
export type Suggestion = { help: string } & ({ cmd: string } | { action: ServiceAction; label: string })
export const serviceSteps: Suggestion[] = [
  { cmd: commands.cat, help: 'まずユニットファイルを表示し、User と WorkingDirectory の値を確認します。' },
  {
    cmd: commands.status,
    help: 'サービスが起動しているかを調べます。Active の行と、status= に続く値を確認してください。',
  },
  { cmd: commands.journal, help: 'puma.service のログから、直近の6行を古い順に表示します。' },
  {
    cmd: commands.paths,
    help: 'ユニットファイルに書かれたディレクトリと、第22章でPumaを起動したディレクトリを比べます。',
  },
  {
    action: 'fix',
    label: '作業ディレクトリを直して保存',
    help: '管理者が WorkingDirectory を /srv/events に直す操作を再現します。Pumaはまだ起動しません。',
  },
  { cmd: commands.current, help: '保存したユニットファイルの変更を、systemdが読み込んでいるかを調べます。' },
  { cmd: commands.reload, help: '管理者の権限で、ユニットファイルを読み込み直すようにsystemdに指示します。' },
  { cmd: commands.start, help: '読み込み直した設定でPumaを起動します。' },
  { cmd: commands.status, help: 'Active の表示と Main PID を確認します。' },
  { cmd: commands.curl, help: '第22章と同じように、イベント7の募集ページにリクエストを送ります。' },
  { cmd: commands.stop, help: 'ここで一度、管理者の権限でサービスを停止します。' },
  { cmd: commands.journal, help: '停止したときにPumaとsystemdが出力したログを読みます。' },
  {
    action: 'retry',
    label: '異常終了時の自動再起動を設定',
    help: '管理者が Restart を no から on-failure に変えて保存する操作を再現します。',
  },
  { cmd: commands.reload, help: '変更したユニットファイルを読み込み直します。' },
  { cmd: commands.policy, help: 'systemdが読み込んだ Restart の値を確認します。' },
  {
    cmd: commands.start,
    help: 'Pumaを起動します。後で比べるので、上の図に表示されたPIDをメモしておきます。',
  },
  {
    action: 'fail',
    label: '異常終了を再現',
    help: 'Pumaが終了コード1で異常終了する状況を再現します。仮想Linuxの時計を3秒進めます。',
  },
  { cmd: commands.journal, help: '終了コードのログと、自動で再起動したときのログを続けて読みます。' },
  { cmd: commands.count, help: 'systemdが自動で再起動した回数を確認します。' },
  { cmd: commands.curl, help: '再起動したPumaに同じリクエストを送り、レスポンスを確認します。' },
  { cmd: commands.stop, help: '自動再起動の設定は変えずに、今度はコマンドで停止を指示します。' },
  { cmd: commands.status, help: '停止を指示した後に、Pumaが自動で再起動したかを確認します。' },
]
export const checkpoints = {
  status: { step: 1, note: '最初の起動に失敗した直後です。まずサービスの状態を調べます。' },
  fix: {
    step: 4,
    note: '作業ディレクトリの間違いが分かったところです。ユニットファイルを直してからPumaを起動します。',
  },
  retry: {
    step: 12,
    note: '作業ディレクトリを直し、起動と停止を確認したところです。次に、自動再起動の設定を変えます。',
  },
}
export type ServicePoint = keyof typeof checkpoints

export function guideService(step: number, s: ServiceState, e?: VisitEntry) {
  const next = (step: number, note: string) => ({ step, note })
  const auto = s.loaded.retry === 'on-failure'
  const pending = s.file.cwd !== s.loaded.cwd || s.file.retry !== s.loaded.retry
  if (s.action === 'fix')
    return next(
      5,
      '保存したファイルの作業ディレクトリは /srv/events です。systemdが読み込んだ設定は、まだ /srv/event のままです。',
    )
  if (s.action === 'retry')
    return next(13, 'ユニットファイルを保存しました。systemdが読み込んだ設定は、まだ Restart=no のままです。')
  if (s.action === 'fail')
    return s.pid
      ? next(17, 'PID ' + s.previous + ' のPumaが異常終了し、3秒後にPID ' + s.pid + ' で再起動しました。')
      : next(11, '自動再起動を設定していないので、Pumaは停止したままです。')
  const line =
    e?.command
      .trim()
      .replace(/\s+/g, ' ')
      .replace(/\bpuma(?= |$)/, unit) ?? ''
  const cmd = line.replace(/^sudo (?=systemctl (?:show|cat|status) |journalctl )/, '')
  if (cmd === commands.directory)
    return next(
      pending ? 5 : s.loaded.cwd === '/srv/event' ? 3 : s.pid ? 9 : 7,
      'systemdが読み込んだ作業ディレクトリは ' +
        s.loaded.cwd +
        ' です。保存したユニットファイルの内容は systemctl cat で確認できます。',
    )
  if (cmd === commands.cat)
    return next(
      pending ? (s.file.retry === 'on-failure' ? 13 : 5) : 1,
      'systemctl cat で表示されるのは、保存したユニットファイルです。現在の状態は systemctl status で確認します。',
    )
  if (cmd === commands.current)
    return next(
      pending ? (s.file.retry === 'on-failure' ? 13 : 6) : s.pid ? 9 : 7,
      pending
        ? 'yes はユニットファイルの変更をまだ読み込んでいないという意味です。'
        : 'no なら、保存したユニットファイルは読み込み済みです。',
    )
  if (cmd === commands.reload && !e?.code)
    return next(
      s.loaded.cwd === '/srv/event' ? 3 : auto ? 14 : s.pid ? 8 : 7,
      'ユニットファイルを読み込み直しました。daemon-reload だけでは、Pumaは起動も停止もしません。',
    )
  if (cmd === commands.paths)
    return next(
      s.file.cwd === '/srv/event' ? 4 : pending ? 5 : 7,
      'アプリがあるのは、末尾に s が付く /srv/events です。',
    )
  if (cmd === commands.status || cmd === 'systemctl status ' + unit) {
    if (pending) return next(5, '保存したユニットファイルの変更は、まだ読み込まれていません。')
    if (s.pid)
      return next(
        auto ? 16 : 9,
        'active (running) は、サービスが稼働中であることを表します。Main PID は ' + s.pid + ' です。',
      )
    if (s.status === 'failed')
      return next(
        s.loaded.cwd === '/srv/event' ? 2 : 11,
        'failed は直前の起動や実行に失敗したことを表します。ログで原因を調べます。',
      )
    return next(
      auto ? 15 : 11,
      auto
        ? '停止を指示したので inactive (dead) になりました。on-failure を設定していても、この場合は再起動しません。'
        : 'サービスは停止しています。終了するまでの経過をログで確認します。',
    )
  }
  if (cmd === commands.journal || cmd === 'journalctl -u ' + unit) {
    if (s.loaded.cwd === '/srv/event')
      return next(
        pending ? 5 : 3,
        'CHDIR は作業ディレクトリに移動できなかったことを表します。Pumaを起動する前に失敗しています。',
      )
    if (s.pid)
      return next(
        s.restarts ? 18 : 9,
        s.restarts
          ? '終了コード1のログに続いて、再起動のログが出力されています。'
          : '起動したときのログに、Pumaが待ち受けるアドレスとポートが出ています。',
      )
    if (!e?.stdout.includes('Gracefully stopping') && !e?.stdout.includes('status=1/FAILURE')) {
      return next(
        pending ? 5 : 7,
        'Pumaは起動していません。systemdが読み込んだ設定と、直前の終了理由を確認してから起動します。',
      )
    }
    return next(
      pending ? 13 : auto ? 15 : 12,
      s.status === 'inactive'
        ? '停止を指示した後に、Pumaが処理中のリクエストの完了を待ったログがあります。'
        : '終了コード1で異常終了しています。自動再起動の設定を確認します。',
    )
  }
  if (cmd === commands.policy && !e?.code)
    return next(
      pending ? 13 : s.pid ? (auto ? 16 : 9) : auto ? 15 : 7,
      'systemdが読み込んだ設定は Restart=' + s.loaded.retry + ' です。',
    )
  if (cmd === commands.count)
    return next(
      s.pid ? 19 : auto ? 15 : 7,
      '自動で再起動した回数は ' + s.restarts + ' 回です。手動で起動した回数は含みません。',
    )
  if (
    e?.stderr &&
    e.code &&
    pending &&
    (cmd === commands.start || cmd === 'sudo systemctl restart puma.service')
  )
    return next(
      5,
      '保存しただけでは、systemdが使う作業ディレクトリは変わりません。NeedDaemonReload を確認してから、ユニットファイルを読み込み直します。',
    )
  if (e?.stderr && e.code)
    return next(
      pending ? 5 : s.loaded.cwd === '/srv/event' ? 2 : step,
      'エラーの内容、コマンドを実行したユーザー、systemdが読み込んだ設定を確認します。',
    )
  if (cmd === commands.start || cmd === 'sudo systemctl restart puma.service')
    return next(auto ? 16 : 8, '起動を指示しました。出力がなくても、サービスの状態とレスポンスを確認します。')
  if (cmd === commands.stop && s.status === 'failed')
    return next(
      pending ? 5 : s.loaded.cwd === '/srv/event' ? 2 : 11,
      'Pumaは動いていないので、停止を指示しても failed のまま変わりません。ログで原因を調べます。',
    )
  if (cmd === commands.stop)
    return next(
      auto ? 21 : 11,
      'サービスを停止しました。停止を指示した場合は、異常終了とは扱いが異なります。',
    )
  if (cmd === commands.curl && s.pid)
    return next(
      auto ? 20 : 10,
      'イベント7の名前が返りました。サービスの状態に加えて、HTTPのレスポンスでも動作を確認できました。',
    )
  return next(step, '表示中の例を実行すると、続きに進めます。')
}
