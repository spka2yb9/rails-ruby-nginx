import data from '../../examples/runtime/loading.json'

export const changes = [
  { value: 'model', label: 'モデルの文字列' },
  { value: 'setting', label: 'イニシャライザの設定' },
  { value: 'mismatch', label: 'クラス名の間違い' },
] as const
export type Change = (typeof changes)[number]['value']
export const stages = ['起動', '最初の表示', 'ファイルの変更', '2回目の表示', '再起動', '再起動後の表示']
export const environments = ['development', 'production'] as const
export type Side = (typeof environments)[number]
export type LoadingView = { change: Change; step: number }
export const firstView: LoadingView = { change: 'model', step: 0 }
export function pickCase(change: Change) {
  const item = data.cases.find((c) => c.change === change)
  if (!item) throw Error('この変更の実行記録が見つかりません。')
  return item
}

export const marks: Record<string, [string, string]> = {
  application: ['config/application.rb', 'アプリのクラスを定義し、すべての環境に共通する設定を書くファイルです。'],
  initialize: ['Rails.application.initialize!', 'config/environment.rb で呼び出し、Railsの初期化を始めます。'],
  development: [
    'config/environments/development.rb',
    'この設定では、クラスが必要になったときにファイルを読み込み、ファイルの変更も検知します。',
  ],
  production: [
    'config/environments/production.rb',
    'この設定では、起動中に対象のファイルをまとめて読み込みます。ファイルの変更は検知しません。',
  ],
  initializer: ['config/initializers/roster.rb', '見出しの先頭に付ける文字列を設定します。'],
  prepare: [
    'to_prepare',
    'アプリの起動中と、コードを再読み込みするときに実行されるブロックです。このアプリでは実行されたことだけを記録しています。',
  ],
  eager: ['before_eager_load', '対象のファイルをまとめて読み込む直前に実行されるブロックです。'],
  model: [
    'app/models/roster_title.rb',
    'このファイルの先頭の行が実行されました。Zeitwerkは最後まで読み込んだ後に、必要な定数が定義されたかどうかも調べます。',
  ],
  ready: ['after_initialize', 'アプリの初期化が終わった後に実行されるブロックです。'],
  show: [
    'RosterController#show',
    '見出しを返すアクションの実行が始まりました。この後、RosterTitle.text を呼び出します。',
  ],
}
export function phase({ change, step }: LoadingView, side: Side) {
  const run = pickCase(change)[side]
  const item = [run.boot, run.first, null, run.next, run.reboot, run.last][step]
  if (step === 2)
    return {
      kind: 'edited',
      log: [],
      body: 'まだ表示していません',
      note: 'ファイルを変更しただけで、リクエストはまだ送っていません。',
    } as const
  if (!item)
    return {
      kind: 'skipped',
      log: [],
      body: 'リクエストなし',
      note: 'アプリを起動できなかったので、名簿を開くリクエストは送っていません。',
    } as const
  if ('error' in item && item.error)
    return {
      kind: 'failed',
      log: item.log,
      body: item.error,
      note:
        step === 4
          ? '初期化の途中でエラーになり、起動できませんでした。'
          : 'アクションが見出しを作る途中でエラーになりました。',
    } as const
  if ('status' in item && item.status) {
    const same = item.same
    return {
      kind: 'shown',
      log: item.log,
      body: item.body,
      note:
        same == null
          ? 'HTTP ' + item.status + '　見出しが表示されました。'
          : same
            ? 'HTTP ' + item.status + '　前回と同じクラスを使いました。'
            : 'HTTP ' + item.status + '　同じ名前で新しいクラスが作られました。',
    } as const
  }
  return {
    kind: 'ready',
    log: item.log,
    body: '起動完了',
    note:
      item.state === 'waiting'
        ? 'RosterTitle は必要になったときに読み込みます。'
        : 'RosterTitle は読み込み済みです。',
  } as const
}
export function takeaway({ change, step }: LoadingView) {
  if (step === 0) return '「最初の表示」に進む前に、roster_title.rb を読み込んだのがどちらの環境かを確認しましょう。'
  if (step === 1)
    return 'どちらの環境でも同じ見出しが表示されました。開発環境でモデルのファイルを初めて読み込んだのは、show の実行が始まった後です。'
  if (step === 2) return 'アプリを再起動せずに、もう一度名簿を開きます。それぞれの環境で見出しは変わるでしょうか。'
  if (step === 3) {
    if (change === 'model')
      return '変更を検知したのは開発環境だけです。本番環境は、最初に読み込んだコードを使い続けています。'
    if (change === 'setting')
      return 'どちらも「受付」のままです。「実行した順番」に、イニシャライザの行はあるでしょうか。'
    return '本番環境では、最初に読み込んだクラスで表示できました。変更後のファイルで起動できるかどうかを、次のステップで調べます。'
  }
  if (change === 'mismatch')
    return step === 4
      ? '本番環境では、起動中にクラス名の間違いを検出しました。開発環境が同じファイルを読み込むのはいつでしょうか。'
      : '開発環境でも、RosterTitle が必要になったところでエラーになりました。ファイル名とクラス名の対応を確認してください。'
  if (step === 4) return 'どちらも新しいプロセスで起動しました。最初のリクエストを送り、表示される見出しを確認します。'
  return change === 'model'
    ? 'どちらも「当日名簿」になりました。本番環境では、再起動したときに変更後のコードを読み込みました。'
    : 'どちらも「本部」になりました。再起動すると、イニシャライザも実行し直します。'
}
