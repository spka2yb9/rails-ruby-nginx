import records from '../../examples/first_commands/records.json'
import spec from '../../examples/first_commands/app/spec/requests/notices_spec.rb?raw'

interface Run {
  command: string
  output: string
  ok: boolean
}

// 第5章　1つのspecファイルを、コマンドとアプリのコードを変えて実行する。
export const appCodes = [
  { value: 'complete', label: 'そのまま' },
  { value: 'missing', label: '日時を代入する行を消す' },
] as const
export const specCommands = [
  { value: 'all', label: 'すべて' },
  { value: 'documentation', label: 'テスト名も表示' },
  { value: 'line', label: '12行目だけ' },
] as const
export type AppCode = (typeof appCodes)[number]['value']
export type SpecCommand = (typeof specCommands)[number]['value']

/** specファイルに書いたテストの名前と、何行目にあるか */
export const examples = [...spec.matchAll(/^ *it "(.+)" do$/gm)].map(({ 1: title, index }) => ({
  title,
  line: spec.slice(0, index).split('\n').length,
}))
export const specRun = (code: AppCode, command: SpecCommand): Run & { results: ('pass' | 'fail' | 'skip')[] } => {
  const run = records.specs[code][command]
  return {
    ...run,
    results: examples.map(({ line }) =>
      command === 'line' && !run.command.endsWith(':' + line)
        ? 'skip'
        : run.output.includes(`notices_spec.rb:${line} #`)
          ? 'fail'
          : 'pass',
    ),
  }
}

// 第6章　カラム名の打ち間違いを、3通りの方法で直す。
export const repairs = [
  { value: 'edit', label: 'ファイルだけを書き換える' },
  { value: 'rollback', label: '取り消してから適用し直す' },
  { value: 'add', label: '新しいマイグレーションを追加する' },
] as const
export type Repair = (typeof repairs)[number]['value']
export const people = [
  { value: 'mine', label: '自分のPC', before: '間違えたまま適用済み' },
  { value: 'applied', label: '同僚のPC', before: '間違えたまま適用済み' },
  { value: 'pending', label: '別の同僚のPC', before: 'まだ適用していない' },
] as const

/** それぞれのPCで実行したコマンド、出力のうちテーブルを変えた行、最後のカラム名 */
export const repaired = (way: Repair) =>
  people.map((p) => {
    const { logs, columns } = records.migrations[way][p.value]
    return {
      ...p,
      logs: logs.map(({ command, output }) => ({ command, changes: output.match(/^-- .*$/gm) ?? [] })),
      column: columns.at(-1)!,
    }
  })
/** 先頭のコメントと、文字コードの指定を除いた定義 */
export const schema = records.schema.replace(/^#.*\n/gm, '').replace(/ charset: .+?,(?= force)/, '').trim()
/** 空行を除いたエラーの最初の3行 */
export const irreversible = records.irreversible.output.split(/\n+/).slice(0, 3).join('\n')
export const status = records.status[0].output.trim()
/** 値を渡さずに保存したときのエラーと、本番環境のDBを作り直そうとしたときのエラー */
export const missing = records.missing.split(' (')[0].replace('Mysql2::Error: ', '')
export const rebuilt = records.rebuild
export const guarded = rebuilt.production.reset.output
  .split('\n')
  .slice(0, 4)
  .join('\n')
  .replace(' run a destructive', ' run\n  a destructive')
  .replace('database. (', 'database.\n  (')

// 第7章　Railsコンソールに入力した式と、その出力。
export const consoleResults: Record<string, string> = records.console.results
export const consoleOpening = records.console.opening
export const changed = records.changes
