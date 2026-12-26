import type { Result } from '../run.worker'
import source from './look.rb?raw'

/** 実習で選べるコード。ask は、実行する前に予想してもらう問い。 */
export interface Script {
  label: string
  code: string
  ask: string
}
export interface ScriptSet<K extends string = string> {
  file: string
  scripts: Record<K, Script>
  /** コードより前に実行する準備 */
  before?: string
  /** コードの後に実行する処理。RSpecの書き方のテストも書ける。 */
  after?: string
  /** ブロックとメソッドの呼び出しも記録する */
  watch?: boolean
}

/** Rubyの値。id が同じ配列とハッシュは、同じオブジェクト。c は Struct か Data のクラスの名前、r は範囲の始まりと終わり。 */
export type Shape =
  | string
  | { a: Shape[]; id: number; size: number }
  | { h: [string, Shape][]; id: number }
  | { c: string; h: [string, Shape][] }
  | { r: [Shape, Shape]; open: boolean }
export interface Step {
  t: 'block' | 'return'
  line: number
  name: string | null
  /** メソッドが定義されているクラスかモジュールの名前 */
  owner: string | null
  /** 受け取った引数と、終わったときの引数 */
  args: Record<string, Shape>
  after: Record<string, Shape>
  value: Shape | null
  /** 例外で終わったときの、例外クラスの名前 */
  raised: string | null
  depth: number
  vars: Record<string, Shape>
}
export type LookEvent =
  | Step
  | { t: 'call'; name: string; args: Record<string, Shape>; depth: number }
  | {
      t: 'raise'
      line: number
      from: number | null
      /** 受け取った例外をもう一度発生させた行 */
      again: number | null
      name: string
      text: string
      vars: Record<string, Shape>
    }
  | { t: 'rescue'; line: number; name: string }
  | { t: 'fact'; [key: string]: unknown }
export interface Look {
  events: LookEvent[]
  /** 出力した行と、それを出力したコードの行番号 */
  out: { line: number | null; text: string }[]
  /** 途中で止まった例外。line は発生した行、from はその行を含むメソッドを呼び出した行 */
  error?: { name: string; text: string; line?: number; from?: number }
  /** 最後の行か、例外で止まった行での変数の値 */
  vars: Record<string, Shape>
  tests: NonNullable<Result['examples']>
}

export const lookInput = ({ file, before = '', after = '', watch = false }: ScriptSet, code: string) => ({
  lang: 'Ruby' as const,
  code,
  file,
  support: { file: '準備', code: `${source}\n${before}\nLook.start(${JSON.stringify(file)}, ${watch}, binding)` },
  spec: { file: '後処理', code: `Look.finish(binding)\n${after}` },
})

export function readLook({ printed = '', examples = [] }: Pick<Result, 'printed' | 'examples'>): Look {
  const look: Look = { events: [], out: [], vars: {}, tests: examples }
  let open = false
  for (const line of printed.split('\n').filter(Boolean)) {
    const e = JSON.parse(line.slice(1))
    if (e.t === 'end') look.vars = e.vars
    else if (e.t !== 'out') look.events.push(e)
    else {
      // puts と p は、値と改行を分けて出力する。改行が来るまでを1行にまとめる。
      const last = look.out.at(-1)
      if (open && last) last.text += e.text
      else look.out.push({ line: e.line, text: e.text })
      open = !e.text.endsWith('\n')
    }
  }
  for (const o of look.out) o.text = o.text.replace(/\n$/, '')
  const [broken] = examples
  if (examples.length === 1 && !broken.name && broken.state === 'error') {
    const [, name, text] = broken.message.match(/^(\S+?): ([^]*)$/)!
    const raise = look.events.findLast((e) => e.t === 'raise')
    // 1行目がメッセージで、2行目以降に場所が続く。文法の誤りだけは、コードの抜粋が続く。
    look.error =
      name === 'SyntaxError'
        ? { name, text }
        : { name, text: raise?.text ?? text.split('\n')[0], line: raise?.line, from: raise?.from ?? undefined }
    look.vars = raise?.vars ?? {}
    look.tests = []
  }
  return look
}

/** Rubyの inspect に近い書き方で表示する。 */
export function shapeText(shape: Shape | null, inner = false): string {
  if (shape === null) return ''
  if (typeof shape === 'string') return inner ? shape.replace(/（.*）$/, '') : shape
  if ('r' in shape) return shape.r.map((v) => shapeText(v, true)).join(shape.open ? '...' : '..')
  if ('c' in shape) return `${shape.c}(${shape.h.map(([k, v]) => `${k}: ${shapeText(v, true)}`).join(', ')})`
  if ('a' in shape)
    return `[${shape.a.map((v) => shapeText(v, true)).join(', ')}${shape.size > shape.a.length ? ', …' : ''}]`
  if (!shape.h.length) return '{}'
  return `{${shape.h.map(([k, v]) => (k[0] === ':' ? `${k.slice(1)}: ` : `${k} => `) + shapeText(v, true)).join(', ')}}`
}

export interface BlockGroup {
  line: number
  steps: Step[]
  /** ブロックの中で中身が変わらなかった引数 */
  given: string[]
  /** ブロックの中で変わった引数と、外側の変数 */
  changed: string[]
}
/** 終わったメソッドの記録 */
export const returns = (events: LookEvent[]) => events.filter((e): e is Step => e.t === 'return')
/** 引数か、ブロックの外側の変数の、ブロックが終わったときの値 */
export const settled = (step: Step, name: string) => step.after[name] ?? step.vars[name]
/** ブロックの記録を、書かれている行ごとにまとめる。 */
export function blockGroups(events: LookEvent[]): BlockGroup[] {
  const groups = new Map<number, Step[]>()
  for (const e of events) if (e.t === 'block') groups.set(e.line, [...(groups.get(e.line) ?? []), e])
  const text = (shape: Shape) => JSON.stringify(shape)
  // 入れ子のブロックは内側が先に終わるので、コードの順に並べ直す。
  return [...groups].sort(([a], [b]) => a - b).map(([line, steps]) => {
    const params = Object.keys(steps[0].args)
    const touched = params.filter((n) => steps.some((s) => text(s.args[n]) !== text(s.after[n])))
    const outer = Object.keys(steps[0].vars).filter((n) => new Set(steps.map((s) => text(s.vars[n]))).size > 1)
    return { line, steps, given: params.filter((n) => !touched.includes(n)), changed: [...touched, ...outer] }
  })
}
