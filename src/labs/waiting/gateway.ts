import records from '../../../examples/gateway/records.json'
import type { SpanRow } from '../../chapters/waiting/parts'

export const gatewayData = records

export const buffers = [
  { value: 'off', label: 'バッファリングなし' },
  { value: 'on', label: 'バッファリングあり' },
  { value: 'accel', label: 'Nginxがファイルを送信' },
] as const
export type Buffer = (typeof buffers)[number]['value']
export function bufferPick(mode: Buffer) {
  const r = records.buffers.find((b) => b.mode === mode)!
  const rows: SpanRow[] = [
    { name: '写真のダウンロード', spans: [{ name: '受信', from: r.start, to: r.received, tone: 0 }] },
    {
      name: 'Pumaのスレッド',
      spans: [
        {
          name: mode === 'accel' ? 'ファイルの場所を返す' : '写真の書き出し',
          from: r.download,
          to: r.written,
          tone: 2,
        },
        { name: '募集ページ', from: r.page, to: r.served, tone: 1 },
      ],
    },
    { name: '募集ページの表示', spans: [{ name: '待ち時間', from: r.asked, to: r.served, tone: 1 }] },
  ]
  return {
    rows,
    wait: r.served - r.asked,
    held: r.written - r.download,
    end: Math.ceil(r.received / 500) * 500,
  }
}

export const fileSizes = [
  { value: '200000', label: '200KB' },
  { value: '2000000', label: '2MB' },
  { value: '12000000', label: '12MB' },
] as const
export type FileSize = (typeof fileSizes)[number]['value']
export const limits = [
  { value: 'default', label: '設定なし（1MB）' },
  { value: 'large', label: '10m（10MB）' },
] as const
export type Limit = (typeof limits)[number]['value']
export const sizePick = (limit: Limit, size: FileSize) =>
  records.sizes.find((s) => s.limit === limit && s.size === Number(size))!

export const troubles = [
  { value: 'ok', label: '問題なし' },
  { value: 'refused', label: 'Pumaが停止中' },
  { value: 'connect', label: '接続がタイムアウト' },
  { value: 'read', label: '処理に2秒かかる' },
  { value: 'closed', label: '処理中に強制終了' },
  { value: 'client', label: 'ユーザーが先に閉じる' },
] as const
export type Trouble = (typeof troubles)[number]['value']
export const pickCase = (name: string) => records.cases.find((c) => c.name === name)!
export function troubleRows(name: string): SpanRow[] {
  const c = pickCase(name)
  const at = (mark: string) => c.marks.find((m) => m.name === mark)?.ms
  const [got, log, start, saved] = [at('got')!, at('log')!, at('start'), at('saved')]
  return [
    {
      name: 'ユーザー',
      spans: [
        {
          name: c.status ? `${c.status}が返るまで` : '画面を閉じるまで',
          from: 0,
          to: got,
          tone: c.status === 201 ? 1 : 4,
        },
      ],
    },
    { name: 'Nginx', spans: [{ name: 'Pumaに転送中', from: 0, to: log, tone: 0 }] },
    {
      name: 'Rails',
      spans:
        start === undefined
          ? []
          : [
              {
                name: saved === undefined ? '強制終了されるまで' : '予約を保存するまで',
                from: start,
                to: saved ?? log,
                tone: 2,
              },
            ],
      empty: 'リクエストが届いていません',
    },
  ]
}
/** NginxとRailsのログから、このリクエストの行だけを取り出す。 */
export const caseLogs = (name: string) => {
  const c = pickCase(name)
  return { nginx: [c.access, ...c.error], rails: c.rails }
}

/** 「502と504の発生元」の節で使うサンプル。NginxとRailsの行は実行記録、ロードバランサーの行はALBの項目に合わせて作ったもの。 */
export const incidents = [
  { value: 'refused', label: 'サンプル1', status: 502, target: '502' },
  { value: 'app', label: 'サンプル2', status: 502, target: '502' },
  { value: 'read', label: 'サンプル3', status: 504, target: '504' },
  { value: 'client', label: 'サンプル4', status: 504, target: '-' },
  { value: 'down', label: 'サンプル5', status: 502, target: '-' },
] as const
export type Incident = (typeof incidents)[number]['value']
export const sources = [
  { value: 'lb', label: 'ロードバランサー' },
  { value: 'nginx', label: 'Nginx' },
  { value: 'rails', label: 'Rails' },
] as const
export type Source = (typeof sources)[number]['value']
export function incidentLogs(name: Incident) {
  const { status, target } = incidents.find((i) => i.value === name)!
  const lb = [
    `https ${status} ${target} "POST https://events.example.com:443/events/12/reservations HTTP/1.1"`,
  ]
  if (name === 'down') return { lb, nginx: [] as string[], rails: [] as string[] }
  return { lb, ...caseLogs(name) }
}
/** 選んだ場所が502や504を返したと言えるかを、ログの値だけから判定する。 */
export function trace(name: Incident, source: Source): { fits: boolean; why: string } {
  const { target } = incidents.find((i) => i.value === name)!
  const { nginx, rails } = incidentLogs(name)
  const served = rails.find((l) => /Completed 50\d/.test(l))
  if (source === 'rails') {
    if (served)
      return { fits: true, why: 'Railsのログに Completed 502 があります。予約の処理が502を返しました。' }
    return {
      fits: false,
      why: rails.length
        ? 'Railsのログは Completed 201 です。ユーザーに返ったステータスコードは、別の場所が返したものです。'
        : 'Railsのログに、このリクエストの行がありません。',
    }
  }
  if (target === '-')
    return source === 'lb'
      ? {
          fits: true,
          why: nginx.length
            ? 'Nginxからレスポンスを受け取る前に、ロードバランサーがタイムアウトしました。Nginxのアクセスログは499です。サンプルでは、ロードバランサーのタイムアウトを0.4秒に短くしています。'
            : 'Nginxに接続できなかったので、ロードバランサーが502を返しました。Nginxのログには行がありません。',
        }
      : {
          fits: false,
          why: nginx.length
            ? 'Nginxのアクセスログは499です。レスポンスを返す前に、ロードバランサーが接続を閉じました。'
            : 'Nginxのログに、このリクエストの行がありません。',
        }
  if (source === 'lb')
    return {
      fits: false,
      why: 'ログの2つ目はNginxから受け取ったステータスコードです。ロードバランサーはそれをそのまま返しました。',
    }
  return nginx.length > 1
    ? {
        fits: true,
        why: nginx[1].includes('refused')
          ? 'エラーログに、Pumaへの接続エラーが出力されています。'
          : 'エラーログに、Pumaのレスポンスを待っている間のタイムアウトが出力されています。Railsはその後も処理を続けました。サンプルでは、Nginxのタイムアウトを1秒に短くしています。',
      }
    : { fits: false, why: 'Nginxのエラーログに行がありません。Pumaから受け取った502を、そのまま返しました。' }
}
