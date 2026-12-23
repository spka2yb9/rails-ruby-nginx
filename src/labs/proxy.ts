import log from '../../examples/proxy_records.json'
import server from '../../examples/server_records.json'

export const targets = [
  ['event', 'イベント7の募集ページ', '/events/7'],
  ['absent', 'イベント8の募集ページ', '/events/8'],
  ['asset', '受付の案内', '/assets/guide.txt'],
  ['missing', '古い案内', '/assets/missing.txt'],
] as const
export const conditions = [
  ['normal', '通常の設定'],
  ['dns', '名前解決に失敗'],
  ['connection', '8443番ポートの待ち受けを停止'],
  ['certificate', '証明書と違うホスト名で開く'],
  ['forward', '9293番ポートに転送'],
] as const
export type Target = (typeof targets)[number][0]
export type Condition = (typeof conditions)[number][0]

interface Trace {
  url: string
  path: string
  steps: string[][]
  failedAt?: number
  error?: string
  response?: typeof log.event
  direct?: string[]
  note: string
  comparison?: string
}

export function trace(target: Target, condition: Condition): Trace {
  const path = targets.find(([key]) => key === target)![2]
  const host = condition === 'certificate' ? 'other.test' : 'events.test'
  const url = 'https://' + host + ':8443' + path
  const direct = target === 'event' ? server.ok : target === 'absent' ? server.notFound : undefined
  const early = condition === 'dns' || condition === 'connection' || condition === 'certificate'
  const wrongPort = condition === 'forward' && !!direct
  const steps = [
    ['名前解決', '127.0.0.1'],
    ['TCP接続', '8443番ポート'],
    ['TLS', '証明書を検証'],
    ['HTTP処理', direct ? 'Nginxが転送' : 'Nginxがファイルを検索'],
    [wrongPort ? '転送先' : direct ? 'Puma・Rails' : '静的ファイル', ''],
  ]
  const base = { url, path, direct, steps }
  if (early) {
    const failedAt = { dns: 0, connection: 1, certificate: 2 }[condition]
    steps[failedAt][1] = ['失敗', '接続を拒否', 'ホスト名が不一致'][failedAt]
    return {
      ...base,
      failedAt,
      error: condition === 'dns' ? 'curl: (6) Could not resolve host: events.test' : log[condition],
      note: {
        dns: '接続先のIPアドレスが分からず、TCPで接続する前に失敗しました。まずURLのホスト名を確認します。',
        connection:
          'IPアドレスは分かりましたが、8443番ポートへの接続を拒否されました。サーバーで待ち受けているポートを調べます。',
        certificate:
          '8443番ポートには接続できました。証明書のホスト名 events.test が、URLの other.test と一致しないので、HTTPのリクエストを送る前に失敗しました。',
      }[condition],
      comparison:
        'Pumaには直接接続できます。直接送る場合は、名前解決、8443番ポートへの接続、証明書の検証を行いません。',
    }
  }

  const response = wrongPort ? (target === 'event' ? log.bad7 : log.bad8) : log[target]
  steps[4][1] = wrongPort
    ? '9293番ポートで拒否'
    : direct
      ? '9292番ポート'
      : target === 'asset'
        ? 'ファイルあり'
        : 'ファイルなし'
  const note = {
    event: 'Nginxが9292番ポートに転送し、Railsがイベント7の名前を返しました。',
    absent:
      '9292番ポートから404が返りました。リクエストはRailsに届きましたが、イベント8はありません。古い案内を開いたときの404と比べてください。',
    asset: 'Nginxが案内のファイルを読み込み、そのまま返しました。転送していないので、upstream は「-」です。',
    missing:
      'Nginxが古い案内のファイルを見つけられず、404を返しました。イベント8の募集ページと違い、Pumaには転送していません。',
  }[target]
  return {
    ...base,
    response,
    failedAt: wrongPort || target === 'missing' ? 4 : undefined,
    error: wrongPort ? log.connectError : target === 'missing' ? '…' + log.missingError : undefined,
    note: wrongPort
      ? 'Nginxが9293番ポートに接続しようとして、拒否されました。次は、Pumaが待ち受けている9292番ポートに直接リクエストを送ってください。'
      : note + (condition === 'forward' ? ' 静的ファイルを返す処理には、転送先の変更は影響しません。' : ''),
    comparison: wrongPort
      ? '9292番ポートからはレスポンスが返ります。Nginxが接続しようとしたポートと、Pumaが待ち受けているポートが違います。'
      : '同じパスにリクエストを送ると、Nginx経由でもPumaに直接送っても、同じステータスコードと本文が返りました。',
  }
}
