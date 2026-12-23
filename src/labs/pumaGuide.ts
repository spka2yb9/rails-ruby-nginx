export const config = 'workers 0\nbind "tcp://127.0.0.1:9292"\n'
export const launch = 'bundle exec puma -C config/puma.rb'
export const socket = "ss -ltnp | grep -F ':9292 '"
export const request = (event: number, port = 9292) => 'curl -i http://127.0.0.1:' + port + '/events/' + event
export const processInfo = (pid: number) => 'ps -p ' + pid + ' -o user,pid,args'
export const terminate = (pid: number) => 'kill -TERM ' + pid

export type Connection = { port: number; event: string; status?: number; pid?: number }
export type PumaStatus = {
  pid?: number
  lastPid?: number
  log: string
  request?: Connection
  history: Connection[]
}

// 今のPumaのPIDを使う。再起動した後に、古いPIDを停止するコマンドは案内しない。
export function pumaExamples(state?: PumaStatus) {
  const id = state?.pid ?? state?.lastPid ?? 4312
  return [
    [socket, 'Pumaを起動する前に、9292番ポートで待ち受けている行があるかを確認します。'],
    [request(7), 'Pumaを起動しないまま、イベント7の募集ページにリクエストを送ります。'],
    [launch, 'ターミナルAでPumaを起動します。起動したら、ターミナルBで確認を続けます。'],
    [processInfo(id), 'ターミナルAに表示されたPIDを指定し、実行ユーザーとコマンドを調べます。'],
    [socket, '起動する前と同じコマンドです。待ち受けているアドレスとPIDを確認します。'],
    [request(7), 'イベント7の募集ページにリクエストを送り、ステータスコードと本文を確認します。'],
    [request(8), 'ポートは変えずに、登録していないイベント8を指定します。'],
    [request(7, 9293), 'イベントIDを7に戻し、今度はポートを9293番に変えます。'],
    [processInfo(id), '停止する前に、このPIDが今も deploy の実行しているPumaかを確認します。'],
    [terminate(id), 'ターミナルAで起動したPumaに、TERMシグナルを送って終了を指示します。'],
    [socket, '停止した後に、9292番ポートの待ち受けがなくなったかを確認します。'],
    [request(7), '最後に同じURLへリクエストを送り、停止する前の結果と比べます。'],
  ] as const
}

export function guidePuma(
  step: number,
  state: PumaStatus,
  line?: { command: string; stdout: string; stderr: string; code: number },
) {
  const next = (step: number, note: string) => ({ step, note })
  const { pid, lastPid, request: sent } = state
  if (!line) return next(3, 'ターミナルAのPumaが接続を待ち受けています。PIDは ' + pid + ' です。')
  const cmd = line.command.trim()
  if (sent) {
    if (sent.status === 200)
      return next(6, 'HTTP 200 と「天体観測会」が返りました。Railsがイベント7を取得できています。')
    if (sent.status === 404)
      return next(
        7,
        'HTTP 404 もレスポンスの1つです。リクエストはRailsに届きましたが、このIDのイベントはありません。',
      )
    if (pid)
      return next(8, sent.port + '番ポートには接続できません。Pumaが待ち受けているのは9292番ポートです。')
    return next(
      2,
      lastPid
        ? 'Pumaを停止したので接続できません。もう一度起動すると、別のPIDになります。'
        : 'Pumaがまだ起動していないので接続できず、HTTPのレスポンスもありません。',
    )
  }
  if (!pid && lastPid && step < 10 && step !== 2)
    return next(
      10,
      'PID ' +
        lastPid +
        ' のプロセスが終了しました。待ち受けがなくなり、接続できなくなったことも確認します。',
    )
  if (line.stderr)
    return next(
      step,
      'エラーになりました。接続先やPIDを確認してください。表示中の例を実行すると続きに進めます。',
    )
  if (cmd === socket) {
    if (!pid)
      return next(
        lastPid ? 11 : 1,
        '9292番ポートの行はありません。grep は、一致する行がないことを表す終了ステータス1を返しました。',
      )
    return next(
      5,
      'LISTEN の行の pid=' +
        pid +
        ' が、ターミナルAのPIDと一致します。待ち受けているのは 127.0.0.1:9292 です。',
    )
  }
  if (pid && cmd === processInfo(pid) && line.stdout.includes('puma'))
    return next(
      step === 8 ? 9 : 4,
      '実行ユーザーは deploy、PIDは ' +
        pid +
        ' です。コマンドの欄に、Pumaのバージョンと待ち受けるアドレスが出ています。',
    )
  return next(step, '表示中の例を実行すると、続きに進めます。')
}
