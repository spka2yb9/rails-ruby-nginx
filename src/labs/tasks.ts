import type { Table } from './sqlSteps'

/** テストが通るまで、Rubyのコードを直す課題 */
export interface RubyTask {
  kind: 'ruby'
  /** 直すファイル。エラーの行番号にも使う。 */
  file: string
  /** 最初に入れておくコード */
  start: string
  /** 書き換えないコード。テストの前に実行する。 */
  support?: { file: string; code: string }
  /** RSpecの書き方の一部だけに対応する。src/labs/ruby/spec.rb を参照 */
  spec: { file: string; code: string }
  /** 解答例 */
  answer: string
  /** 解説で紹介する別の書き方。解答例と同じように、テストが通ることを単体テストで確認する。 */
  others?: string[]
}

/** 期待する結果になるSQLを書く課題 */
export interface SqlTask {
  kind: 'sql'
  tables: { name: string; columns: string[]; rows: (string | number | null)[][] }[]
  start: string
  /** 期待する結果。check があるときは、実行後に check を実行した結果。 */
  expected: Table
  /** 行の順番も比べる */
  ordered?: boolean
  /** 変更するSQLを書く課題で、実行後の状態を調べるSQL */
  check?: string
  answer: string
  /** 解説で紹介する別の書き方 */
  others?: string[]
}

/** 差分を読み、指摘する行を選ぶ課題 */
export interface ReviewTask {
  kind: 'review'
  title: string
  /** 先頭の1文字が +、-、空白、@ のどれかの行 */
  diff: string
  /** レビュアーの指摘。line は diff の行番号で、0から数える。 */
  notes: { line: number; label: string; text: string }[]
}
export type Task = RubyTask | SqlTask | ReviewTask

const quote = (v: string | number | null) =>
  v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${v.replaceAll("'", "''")}'`
/** 課題のテーブルを作るSQL。カラムは 'id INTEGER PRIMARY KEY' のように型まで書く。 */
export const setupSql = (tables: SqlTask['tables']) =>
  tables
    .map(
      ({ name, columns, rows }) =>
        `CREATE TABLE ${name} (${columns.join(', ')});\n` +
        (rows.length ? `INSERT INTO ${name} VALUES\n${rows.map((r) => `(${r.map(quote).join(', ')})`).join(',\n')};\n` : ''),
    )
    .join('')

/** 期待する結果との違いを文にする。同じなら空文字を返す。 */
export function difference(actual: Table | undefined, { expected, ordered }: Pick<SqlTask, 'expected' | 'ordered'>) {
  if (!actual) return '結果の行がありません。'
  if (actual.columns.length !== expected.columns.length)
    return `カラムが${actual.columns.length}個あります。期待する結果は${expected.columns.length}個です。`
  const keys = (rows: string[][]) => rows.map((r) => r.join('\u0000'))
  const [got, want] = [keys(actual.values), keys(expected.values)]
  const count = (list: string[], key: string) => list.filter((k) => k === key).length
  const extra = got.filter((k, i) => count(got.slice(0, i + 1), k) > count(want, k)).length
  const missing = want.filter((k, i) => count(want.slice(0, i + 1), k) > count(got, k)).length
  if (extra || missing)
    return [missing && `足りない行が${missing}行`, extra && `余分な行が${extra}行`].filter(Boolean).join('、') + 'あります。'
  return ordered && got.some((k, i) => k !== want[i]) ? '行はそろっていますが、並び順が違います。' : ''
}

export interface Example {
  name: string
  state: 'ok' | 'failed' | 'error'
  message: string
}
const bytes = (text: string) =>
  `[${new TextEncoder().encode(text).join(',')}].pack("C*").force_encoding("UTF-8")`
/**
 * 課題のコードを実行するRubyのプログラムを組み立てる。
 * 日本語を含む文字列はバイト列で渡す。行番号がずれないように、ファイルごとに分けて eval する。
 */
export function rubyProgram(
  libraries: { spec: string; set: string },
  { code, file, support, spec }: { code: string; file: string; support?: RubyTask['support']; spec?: RubyTask['spec'] },
) {
  const sources = [support, { file, code }, spec].filter((s) => s !== undefined)
  const load = (source: string, name: string) => `eval(${bytes(source)}, TOPLEVEL_BINDING, ${bytes(name)}, 1)`
  return [
    // Set はRubyで書かれた標準ライブラリなので、使うときだけ読み込む。
    ...(sources.some((s) => /\bSet\b|\bto_set\b/.test(s.code))
      ? ['Object.send(:remove_const, :Set)', load(libraries.set, 'set.rb')]
      : []),
    load(libraries.spec, 'spec.rb'),
    'module Screen; TEXT = +""; def self.write(*parts) = parts.sum { |part| TEXT << part.to_s; part.to_s.size }; end',
    '$stdout = Screen',
    'fields = begin',
    ...sources.map((s) => '  last = ' + load(s.code, s.file)),
    spec ? `  TinySpec.run(${bytes(file)})` : '  [["", "ok", last.inspect]]',
    'rescue ScriptError, StandardError, SystemStackError, NoMemoryError => e',
    '  place = e.is_a?(SyntaxError) ? nil : e.backtrace&.first',
    '  [["", "error", "#{e.class}: #{e.message}#{"\\n#{place}" if place}"]]',
    'end',
    '[Screen::TEXT, *fields.map { |f| f.join("\\x1f") }].join("\\x1e")',
  ].join('\n')
}
export function readExamples(output: string): { printed: string; examples: Example[] } {
  const [printed, ...rows] = output.split('\x1e')
  return {
    printed,
    examples: rows.map((row) => {
      const [name, state, message] = row.split('\x1f')
      return { name, state: state as Example['state'], message }
    }),
  }
}
