import type { VisitState } from './visit'

export const connect = 'ssh deploy@web01'
export const move = 'cd /srv/events'
export const openLog = 'less log/staging.log'
export const latest = 'tail -n 6 log/staging.log'
export const narrow = "tail -n 2 log/staging.log | grep -F '[r72]'"
export const trace = "grep -F '[r72]' log/staging.log | tail -n 2"
export const denied = 'cat log/maintenance.log'

export const visitSteps = [
  ['hostname', 'ローカルのターミナルでホスト名を確認します。'],
  [connect, 'ステージングサーバー web01 に、deploy ユーザーで接続します。'],
  ['whoami', 'どのユーザーでコマンドを実行しているかを確認します。'],
  ['hostname', '接続先が、チームから聞いた web01 と一致するかを確認します。'],
  ['pwd', '今いるディレクトリを確認します。'],
  ['ls -l /srv/events', '教えてもらった場所に Gemfile や app があるかを調べます。'],
  [move, 'アプリのディレクトリに移動します。'],
  ['pwd', '移動できたかを確認します。'],
  ['ls -ld log', 'log ディレクトリの所有者と権限を調べます。'],
  ['ls -l log', '2つのファイルの所有者と、左端の記号を比べます。'],
  [denied, '管理者だけが読めるファイルを指定し、どんなエラーが出るかを確認します。'],
  [openLog, 'deploy が読めるログを開きます。スペースキーで次のページに進み、q で終了します。'],
  [latest, '最後の6行にある r71、r72、r73 を比べます。'],
  [narrow, '最後の2行だけを取り出してから、r72 を検索します。'],
  [trace, '今度はファイル全体から r72 を検索し、見つかった行のうち最後の2行を表示します。'],
  ['exit', '調査が終わったら、接続を閉じてローカルに戻ります。'],
] as const

// 操作の順番は自由。接続先や作業ディレクトリを読者が変えた後も、続きを実行できる案内を返す。
export function guideVisit(step: number, s: VisitState) {
  const e = s.entry!
  const cmd = e.command.trim()
  const report = (next: number, note: string) => ({ step: next, note })
  const atApp = s.cwd === '/srv/events'
  if (e.stderr) {
    if (cmd === denied && /permission denied/i.test(e.stderr) && s.remote && atApp)
      return report(11, '管理者専用のログなので読めません。権限を変えなくても調査は続けられます。')
    if (!s.remote)
      return report(
        1,
        '今はローカルのターミナルです。ステージングサーバーのファイルは、接続してから調べます。',
      )
    if (!atApp)
      return report(6, '作業ディレクトリは ' + s.cwd + ' です。アプリのディレクトリに移動してください。')
    return report(
      step,
      'エラーの行で、ファイル名と権限を確認してください。「最初に戻す」を押すと、元のファイルに戻せます。',
    )
  }
  if (!s.remote) {
    if (cmd === 'exit' || cmd === 'logout')
      return report(0, '接続を閉じました。ここからのコマンドはローカルで実行されます。')
    return report(
      1,
      'ローカルでは ' + s.user + '@' + s.hostname + ' です。接続した後の表示と比べてください。',
    )
  }
  if (cmd === connect || !step || step === 1)
    return report(2, 'web01 に接続しました。ローカルの作業ディレクトリは、接続する前のままです。')
  if (!atApp && step >= 7)
    return report(
      6,
      '作業ディレクトリは ' + s.cwd + ' です。ログを調べるには、アプリのディレクトリに戻ります。',
    )
  if (cmd === 'whoami')
    return report(
      3,
      '今のユーザーは ' + e.stdout + ' です。予約サービスに参加者がログインするアカウントとは別のものです。',
    )
  if (cmd === 'hostname')
    return report(4, 'ホスト名は ' + e.stdout + ' です。ステージングサーバーに接続しています。')
  if (cmd === 'pwd' || cmd.startsWith('cd '))
    return report(
      atApp ? (cmd === 'pwd' ? 8 : 7) : 5,
      atApp
        ? 'ここから log/staging.log と指定すれば、アプリのログを読めます。'
        : '接続した直後は、ユーザーのホームディレクトリにいます。',
    )
  if (cmd === 'ls -l /srv/events')
    return report(6, 'Gemfile、app、config、log が見つかりました。作業ディレクトリはまだ変わっていません。')
  if (cmd === 'ls -ld log') return report(9, '先頭の d はディレクトリ、続く rwx は所有者の権限を表します。')
  if (cmd === 'ls -l log')
    return report(10, 'staging.log の所有者は deploy、maintenance.log の所有者は root です。')
  if (e.viewed) return report(12, 'less を終了しました。ファイルの内容は変わりません。')
  if (cmd === latest) return report(13, 'r72 の開始の行のすぐ下に、別のリクエスト r71 の終了の行があります。')
  if (e.code === 1 && !e.stdout && cmd.includes('grep'))
    return report(14, '一致する行は0件でした。grep に渡した行の中に r72 があったかを確認してください。')
  if (e.stdout.includes('[r72] Started') && e.stdout.includes('[r72] Completed 404') && cmd.includes('grep'))
    return report(
      15,
      'r72 は名簿を開いたリクエストで、ステータスコードは404です。404になった理由はこの2行だけでは分かりません。',
    )
  return report(
    step,
    e.code ? '終了ステータスは ' + e.code + ' です。' : '出力と作業ディレクトリを確認してください。',
  )
}
