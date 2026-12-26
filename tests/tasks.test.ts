import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { DefaultRubyVM } from '@ruby/wasm-wasi/dist/node'
import initSqlJs from 'sql.js'
import { beforeAll, describe, expect, it } from 'vitest'
import { runSteps } from '../src/labs/sqlSteps'
import { difference, readExamples, rubyProgram, setupSql, type RubyTask, type Task } from '../src/labs/tasks'

const libraries = {
  spec: readFileSync('src/labs/ruby/spec.rb', 'utf8'),
  set: readFileSync('src/labs/ruby/set.rb', 'utf8'),
}
let ruby: WebAssembly.Module
let SQL: Awaited<ReturnType<typeof initSqlJs>>
beforeAll(async () => {
  ruby = await WebAssembly.compile(await readFile('node_modules/@ruby/3.4-wasm-wasi/dist/ruby.wasm'))
  SQL = await initSqlJs()
}, 20000)
/** ブラウザで実行するときと同じプログラムを、Nodeの中のRubyで実行する。 */
async function run(input: Parameters<typeof rubyProgram>[1]) {
  const { vm } = await DefaultRubyVM(ruby)
  return readExamples(vm.eval(rubyProgram(libraries, input)).toString())
}

describe('演習の課題', () => {
  const files = import.meta.glob<Record<string, Task>>('../src/chapters/**/*.task.ts', { eager: true })
  for (const [path, tasks] of Object.entries(files)) {
    const name = path.split('/').at(-1)!.replace('.task.ts', '')
    for (const [key, task] of Object.entries(tasks)) {
      if (task.kind === 'ruby')
        it(`${name} ${key}　最初のコードでは失敗し、解答例ではすべて成功する`, async () => {
          const attempt = (code: string) => run({ code, file: task.file, support: task.support, spec: task.spec })
          const { examples } = await attempt(task.start)
          expect(examples.some((e) => e.state !== 'ok')).toBe(true)
          for (const code of [task.answer, ...(task.others ?? [])])
            expect((await attempt(code)).examples.filter((e) => e.state !== 'ok')).toEqual([])
        }, 20000)
      else if (task.kind === 'sql')
        it(`${name} ${key}　最初のSQLでは結果が違い、解答例では期待する結果になる`, () => {
          const attempt = (code: string) => {
            const steps = runSteps(SQL, setupSql(task.tables), task.check ? [code, task.check] : [code])
            return steps.some((s) => s.error) ? 'エラー' : difference(steps.at(-1)!.tables.at(-1), task)
          }
          expect(attempt(task.start)).not.toBe('')
          for (const code of [task.answer, ...(task.others ?? [])]) expect(attempt(code)).toBe('')
        })
      // 資料の文字列なども同じファイルに書けるように、課題以外は飛ばす。
      else if (task.kind === 'review')
        it(`${name} ${key}　差分の行と指摘が対応する`, () => {
          const lines = task.diff.split('\n')
          for (const line of lines) expect(line).toMatch(/^[-+ @]|^$/)
          for (const note of task.notes) {
            expect(lines[note.line]).toMatch(/^[-+ ]/)
            expect(note.text.length).toBeGreaterThan(20)
          }
        })
    }
  }
})

describe('ブラウザでRubyを実行する仕組み', () => {
  const spec = (code: string): RubyTask['spec'] => ({ file: 'spec/a_spec.rb', code })
  it('テストごとに、成功、失敗、例外を区別する', async () => {
    const { printed, examples } = await run({
      file: 'a.rb',
      code: 'class Seats\n  def initialize(names) = @names = names\n  def full? = @names.to_set.size >= 2\n  def add(name)\n    puts "追加 #{name}"\n    raise ArgumentError, "名前がありません" if name.empty?\n    @names << name\n  end\nend',
      spec: spec(`RSpec.describe Seats do
  subject(:seats) { described_class.new(names) }
  let(:names) { ["青木"] }
  it("空席がある") { expect(seats).not_to be_full }
  it("増える") { expect { seats.add("伊藤") }.to change { names.size }.by(1) }
  it("例外") { expect { seats.add("") }.to raise_error(ArgumentError, /名前/) }
  context "2人いるとき" do
    let(:names) { ["青木", "伊藤"] }
    it("満席") { is_expected.to be_full }
    it("失敗する") { expect(names).to contain_exactly("森", "青木") }
    it("例外になる") { seats.leave }
  end
end`),
    })
    expect(examples.map((e) => e.state)).toEqual(['ok', 'ok', 'ok', 'ok', 'failed', 'error'])
    expect(examples[4].name).toBe('Seats　2人いるとき　失敗する')
    expect(examples[4].message).toContain('実際の値: ["青木", "伊藤"]')
    expect(examples[5].message).toContain("undefined method 'leave'")
    expect(printed).toBe('追加 伊藤\n追加 \n')
  }, 20000)
  it('構文エラーは、直すファイルの行番号と一緒に表示する', async () => {
    const { examples } = await run({ file: 'app/a.rb', code: 'def a\n  1 +\nend', spec: spec('') })
    expect(examples).toHaveLength(1)
    expect(examples[0]).toMatchObject({ name: '', state: 'error' })
    expect(examples[0].message).toContain('app/a.rb:')
  }, 20000)
  it('SQLの結果の違いを文で説明する', () => {
    const expected = { columns: ['id'], values: [['1'], ['2'], ['2']] }
    const compare = (values: string[][], ordered = false) => difference({ columns: ['n'], values }, { expected, ordered })
    expect(compare([['2'], ['1'], ['2']])).toBe('')
    expect(compare([['2'], ['1'], ['2']], true)).toContain('並び順')
    expect(compare([['1'], ['2'], ['3']])).toBe('足りない行が1行、余分な行が1行あります。')
    expect(difference({ columns: ['a', 'b'], values: [] }, { expected })).toContain('カラムが2個')
    expect(difference(undefined, { expected })).toContain('ありません')
  })
})
