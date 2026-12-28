import records from '../../../examples/server_secrets/records.json'

export const secretsData = records

/** 値を変える前から、新しいサーバーを起動するまでに記録した場面 */
export const moments = [
  { value: 'started', label: '変える前' },
  { value: 'changed', label: '値を変えた後' },
  { value: 'phased', label: 'phased restart' },
  { value: 'restarted', label: '停止して起動' },
  { value: 'offline', label: '接続できないまま停止して起動' },
  { value: 'blocked', label: '接続できないまま新しいサーバーを起動' },
] as const
export type Moment = (typeof moments)[number]['value']

const labels: Record<string, string> = { before: '前の値', after: '新しい値' }
/** Secrets Managerの値が、ファイルを経てPumaに届くまで */
export function placesOf(moment: Moment) {
  const { manager, file, puma } = records.scenes[moment]
  return [
    { place: 'Secrets Manager', value: manager, text: labels[manager] },
    { place: '/run/events/secrets.env', value: file, text: labels[file] ?? 'ファイルがない' },
    { place: 'Pumaのプロセス', value: puma, text: labels[puma] ?? '起動していない' },
  ]
}

export const operations: Record<Moment, string> = {
  started: 'sudo systemctl start puma.service',
  changed: 'Secrets Managerで、DB_PASSWORDを新しい値に変える',
  phased: 'phased restartを実行する',
  restarted: 'sudo systemctl restart puma.service',
  offline: 'sudo systemctl restart puma.service',
  blocked: 'サーバーを起動する',
}
export const logsOf = (moment: Moment) =>
  moment === 'offline' ? [records.offline_log] : moment === 'blocked' ? records.blocked_log : []

export const describeMoment: Record<Moment, string> = {
  started: '3か所とも同じ値です。',
  changed: '変わったのはSecrets Managerの値だけです。',
  phased: 'ワーカーは入れ替わりましたが、Pumaは前の値を使っています。',
  restarted: '起動する前に取り出したので、3か所とも新しい値になりました。',
  offline: '値を変えてから、まだ起動し直していなかったサーバーです。Pumaは起動しましたが、残っていたファイルの前の値を使っています。',
  blocked: '値を取り出せず、前のファイルもないので、Pumaは起動しません。',
}
