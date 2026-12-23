import recording from '../../examples/server_records.json'

export const inspectDatabase =
  "bin/rails runner 'puts Rails.env, ActiveRecord::Base.connection_db_config.database'"
export const countEvents = "bin/rails runner 'puts Event.count'"

export const initial = { ruby: false, secret: false, staging: false, table: false }
export type Setup = typeof initial

// コマンドを上から順に実行し、エラーになった所か、接続先が予定と違う所で止める。別のDBには書き込まない。
export function diagnose(setup: Setup) {
  const lines: { command: string; output: string; failed?: boolean }[] = []
  const stop = (index: number, title: string, note: string, label: string, next: Partial<Setup>) => ({
    index,
    title,
    note,
    label,
    next: { ...setup, ...next },
    lines,
  })
  if (!setup.ruby) {
    lines.push({
      command: 'bundle check',
      output: 'Your Ruby version is 3.3.0, but your Gemfile specified 3.4.8',
      failed: true,
    })
    return stop(
      0,
      'Rubyのバージョンが違います',
      'Gemfile が指定しているのは 3.4.8 です。web01 で使うRubyを切り替えて、もう一度実行します。',
      'Ruby 3.4.8 に切り替えて再実行',
      { ruby: true },
    )
  }
  lines.push({ command: 'bundle check', output: recording.gems })
  if (!setup.secret) {
    lines.push({ command: inspectDatabase, output: recording.missing, failed: true })
    return stop(
      1,
      'DB_PASSWORD が設定されていません',
      'Railsが設定を読み込む途中でエラーになりました。ステージング用のパスワードを管理者に設定してもらい、もう一度実行します。',
      'DB_PASSWORD を設定して再実行',
      { secret: true },
    )
  }
  lines.push({ command: inspectDatabase, output: setup.staging ? recording.target : recording.other })
  if (!setup.staging)
    return stop(
      2,
      '予定と違うデータベースです',
      '環境名は staging ですが、データベース名は events_demo です。ここで作業を止め、DB_NAME を直します。',
      'DB_NAME を events_staging に変えて再実行',
      { staging: true },
    )
  if (!setup.table) {
    lines.push({ command: countEvents, output: recording.noTable, failed: true })
    return stop(
      3,
      'events テーブルがありません',
      'チームが用意した events_staging は空のデータベースです。テーブルと初期データを用意し、イベントが1件登録されたかを確認します。',
      'db:prepare を実行して件数を確認',
      { table: true },
    )
  }
  lines.push({ command: countEvents, output: recording.count })
  return stop(
    4,
    'イベントの件数を取得できました',
    'events テーブルに天体観測会が1件あります。DB_PASSWORD だけを未設定に戻すと、どのコマンドでエラーになるかを試せます。',
    'DB_PASSWORD だけを未設定に戻す',
    { secret: false },
  )
}
