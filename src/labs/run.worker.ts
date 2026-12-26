import { rubyExercise, type RubyExercise } from './investigateRuby'
import { readTables, runSteps, type StepResult, type Table } from './sqlSteps'
import { readExamples, rubyProgram, type Example, type RubyTask } from './tasks'
import setSource from './ruby/set.rb?raw'
import specSource from './ruby/spec.rb?raw'
import rubyUrl from '@ruby/3.4-wasm-wasi/dist/ruby.wasm?url'
import sqliteUrl from 'sql.js/dist/sql-wasm.wasm?url'

export type Run =
  | RubyExercise
  | { lang: 'Ruby'; code: string; name: string; title?: boolean }
  | { lang: 'Ruby'; code: string; deadline: true }
  | { lang: 'Ruby'; code: string; file: string; support?: RubyTask['support']; spec?: RubyTask['spec'] }
  | { lang: 'SQL'; code: string; names: string[] }
  | { lang: 'SQL'; code: string; events: true; previous?: Uint8Array }
  | { lang: 'SQL'; setup: string; steps: string[] }

export interface Result {
  error?: string
  version?: string
  text?: string
  decisions?: boolean[]
  snapshot?: Uint8Array
  rows?: string[][]
  tables?: Table[]
  steps?: StepResult[]
  /** 課題のコードが出力した文字と、テストの結果 */
  printed?: string
  examples?: Example[]
}

async function ruby(input: Extract<Run, { lang: 'Ruby' }>): Promise<Result> {
  const { code } = input
  // Ruby に渡す文字列リテラルはバイト列から作る。編集式は章で扱うメソッドに限る。
  const condition =
    /^!?\s*name(?:\.(?:strip|lstrip|rstrip))?(?:\.empty\?|(?:\.(?:length|size|bytesize))\s*(?:>=?|<=?|==|!=)\s*\d{1,4})$/
  let example: string | undefined
  if ('file' in input) {
    example = rubyProgram({ spec: specSource, set: setSource }, input)
  } else if ('exercise' in input) {
    example = rubyExercise(input)
  } else if ('deadline' in input) {
    if (!/^now[ \t]*(?:<=?|>=?|==|!=)[ \t]*closes_at$/.test(code.trim()))
      throw Error('now と closes_at を < や <= などの比較演算子でつないでください。')
  } else if (input.title) {
    if (!/^title(?:\.(?:strip|upcase|downcase|reverse)){0,4}$/.test(code.trim()))
      throw Error('title に .strip や .upcase などを続けてください。')
  } else if (!condition.test(code.trim())) {
    throw Error(
      'name.strip.empty? や name.length >= 2 のように書いてください。先頭の ! で真偽を反転できます。',
    )
  }
  const { DefaultRubyVM } = await import('@ruby/wasm-wasi/dist/browser')
  const response = await fetch(rubyUrl)
  if (!response.ok) throw Error('Rubyを読み込めませんでした。通信状態を確認して、もう一度実行してください。')
  const { vm } = await DefaultRubyVM(await WebAssembly.compile(await response.arrayBuffer()), {
    consolePrint: false,
  })
  const version = 'Ruby ' + vm.eval('RUBY_VERSION').toString()
  if ('file' in input) return { version, ...readExamples(vm.eval(example!).toString()) }
  if ('exercise' in input) return { version, text: vm.eval(example!).toString() }
  if ('deadline' in input) {
    const decisions = [-1, 0, 1].map((offset) => {
      const setup = 'closes_at = Time.utc(2027, 8, 20, 9)\nnow = closes_at + (' + offset + ')\n'
      return vm.eval(setup + code.trim()).toString() === 'true'
    })
    return { version, decisions }
  }
  const { name, title } = input
  const bytes = Array.from(new TextEncoder().encode(name))
  const source = '[' + bytes.join(',') + '].pack("C*").force_encoding("UTF-8")'
  const value = vm.eval((title ? 'title' : 'name') + ' = ' + source + '\n' + code.trim()).toString()
  return {
    version,
    text: title
      ? value
      : value + (value === 'true' ? '　この条件を満たします。' : '　この条件を満たしません。'),
  }
}

async function sql(input: Extract<Run, { lang: 'SQL' }>): Promise<Result> {
  const { default: initSqlJs } = await import('sql.js')
  const SQL = await initSqlJs({ locateFile: () => sqliteUrl })
  if ('steps' in input) {
    const [{ tables }, ...steps] = runSteps(SQL, input.setup, ['SELECT sqlite_version()', ...input.steps])
    return { version: 'SQLite ' + tables[0].values[0][0], steps }
  }
  const events = 'events' in input
  const db = new SQL.Database(events ? input.previous : undefined)
  try {
    const version = 'SQLite ' + db.exec('SELECT sqlite_version()')[0].values[0][0]
    if (events) {
      if (!input.previous)
        db.run(
          'CREATE TABLE events (id INTEGER PRIMARY KEY, title TEXT NOT NULL, schedule TEXT NOT NULL, capacity INTEGER NOT NULL)',
        )
    } else {
      db.run(
        'CREATE TABLE reservations (id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL, name TEXT NOT NULL)',
      )
      for (const name of input.names) db.run('INSERT INTO reservations(event_id,name) VALUES (7,?)', [name])
    }
    if (!input.code.trim()) throw Error('実行するSQLを入力してください。')
    const tables = readTables(db, input.code)
    if (events) {
      const snapshot = db.export()
      if (snapshot.byteLength > 2_000_000)
        throw Error('練習用のテーブルが大きくなりすぎました。少ない行数で試してください。')
      const values =
        db.exec('SELECT id,title,schedule,capacity FROM events ORDER BY id LIMIT 51')[0]?.values ?? []
      if (values.length > 50) throw Error('練習用のテーブルに保存できるのは50件までです。')
      return { version, tables, snapshot, rows: values.map((row) => row.map((v) => String(v).slice(0, 200))) }
    }
    const remaining = db.exec('SELECT count(*) FROM reservations')[0].values[0][0]
    return {
      version,
      tables,
      text: '実行前 ' + input.names.length + '件 → 実行後 ' + remaining + '件（各結果の先頭50行まで表示）',
    }
  } finally {
    db.close()
  }
}

self.onmessage = async ({ data }: MessageEvent<Run>) => {
  try {
    self.postMessage(await (data.lang === 'Ruby' ? ruby(data) : sql(data)))
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) })
  }
}
