import record from '../../examples/release_records.json'
import { dir, publish } from './deploy'

export const current = dir + '/current'
export const assetPath = record.asset.split(' ')[1]
export const checkRelease = 'cat ' + current + '/REVISION'
export const getEvent = 'GET /events/7'
export const versionHeader = 'X-Events-Release: '
export function eventResponse(data: typeof record.first) {
  return [data.status, versionHeader + data.version, data.body].join('\n')
}

// Capistranoのタスクが終わった時点で、デプロイするディレクトリとcurrentのリンク先のREVISIONを別々に読んだ記録。
export const linkHistory = record.steps
  .map((step) => step.split(' '))
  .filter(([task]) => ['deploy:updating', 'deploy:reverting', 'deploy:publishing'].includes(task))
  .map(([task, revision, , linked]) => [task, revision, linked === '-' ? '未作成' : linked])

export const stages = [
  {
    title: '接続先とユーザーを確認する',
    place: 'ローカルの設定を確認',
    code: 'server "web01", user: "deploy", roles: %w[app web db]\nset :deploy_to, "/srv/events"',
    note: 'staging のデプロイ先は、ステージングサーバーの web01 です。第20章と同じ deploy ユーザーで接続します。',
    next: 'デプロイ先の準備を確認する',
  },
  {
    title: 'デプロイ先にディレクトリを作る',
    place: 'ローカルで実行',
    code: publish + ':check\n\nweb01  /srv/events/releases/\n       /srv/events/shared/log/',
    note: 'deploy:check が必要なディレクトリを作成しました。アプリのファイルはまだありません。次に実行する deploy の中でも、この確認を行います。',
    next: '初回のデプロイを始める',
  },
  {
    title: 'v1のファイルを配置する',
    place: 'ローカルで実行',
    code:
      publish +
      '\n\ndeploy:updating\n  releases/' +
      record.firstDir +
      '/REVISION  →  v1\n  log  →  /srv/events/shared/log',
    note: 'ここからは、1回の deploy の処理を段階ごとに表示します。アプリのディレクトリはデプロイのたびに作り、ログのディレクトリは共有します。',
    next: 'DBとCSSを準備する',
  },
  {
    title: 'v1のディレクトリでDBとCSSを準備する',
    place: 'デプロイのタスクの中で実行',
    code:
      'events:prepare\n  bundle check\n  bin/rails db:prepare\n  bin/rails assets:precompile\n\npublic' +
      assetPath,
    note: '空のデータベースにテーブルと初期データを用意し、CSSを作成しました。current はまだ切り替わっていません。',
    next: 'current を切り替える',
  },
  {
    title: 'current がv1を指す',
    place: 'デプロイの完了後に web01 で確認',
    code:
      'deploy:publishing → deploy:finished\n\nreadlink -f ' +
      current +
      '\n' +
      dir +
      '/releases/' +
      record.firstDir +
      '\n' +
      checkRelease +
      '\nv1',
    note: 'Capistranoの処理はここまでです。Pumaを自動で起動する設定は追加していません。次に、CSSと募集ページをそれぞれ開きます。',
    next: '2つのURLを開く',
  },
  {
    title: 'CSSは200、募集ページは502',
    place: 'Nginx経由のレスポンス',
    code: record.asset + '\n\n' + getEvent + '\n' + record.before.status,
    note: 'NginxはCSSを返しました。募集ページは転送先のPumaがまだ起動していないので、502になりました。次に、第23章の作業ディレクトリのまま起動できるかを確認します。',
    next: '第23章の作業ディレクトリで起動する',
  },
  {
    title: 'Gemfileが見つからず起動に失敗する',
    place: 'web01 で実行',
    code:
      'cd /srv/events\nbundle exec puma -C config/puma.rb\n' +
      record.wrongCwd +
      '\n\n' +
      current +
      '/Gemfile  ← ここにある',
    note: '今回は作業ディレクトリに移動できました。Gemfileがあるのは、その下の current です。管理者がユニットファイルの WorkingDirectory を直します。',
    next: '作業ディレクトリを直して読み込み直す',
  },
  {
    title: '作業ディレクトリを current に変える',
    place: '管理者が web01 で設定',
    code:
      'WorkingDirectory=' +
      current +
      '\n\nsudo systemctl daemon-reload\nsystemctl show puma.service -p WorkingDirectory\nWorkingDirectory=' +
      current,
    note: 'systemdが使う作業ディレクトリが変わりました。ユニットファイルを読み込み直しただけなので、Pumaはまだ停止しています。',
    next: 'Pumaを起動する',
  },
  {
    title: 'サービスの状態を確認する',
    place: 'web01 での操作を再現',
    code: 'sudo systemctl start puma.service\nsystemctl status puma.service --no-pager\n\nActive: active (running)',
    note: 'サービスは起動しました。最後に主催者と同じ経路で募集ページを開き、どのバージョンが何を返すかを調べます。',
    next: 'Nginx経由で募集ページを開く',
  },
  {
    title: 'v1が募集ページを返した',
    place: 'Nginx経由のレスポンス',
    code: getEvent + '\n' + eventResponse(record.first),
    note: 'current のリンク先と、レスポンスを返したバージョンがどちらも v1 でした。イベント7の名前も確認できました。次は予約を保存し、もう一度読み込んで確認します。',
    next: '最初の段階に戻る',
  },
]

export function folders(step: number) {
  return {
    created: step >= 1,
    release: step >= 2,
    prepared: step >= 3,
    published: step >= 4,
    workingDirectory: step >= 7 ? current : dir,
    running: step >= 8,
    checked: step === stages.length - 1,
  }
}
