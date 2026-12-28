import added from '../../../examples/fee/fees/added.rb?raw'
import before from '../../../examples/fee/fees/before.rb?raw'
import earlyReturn from '../../../examples/fee/fees/early_return.rb?raw'
import table from '../../../examples/fee/fees/table.rb?raw'
import records from '../../../examples/fee/records.json'
import { returns, shapeText, type Look, type ScriptSet } from './look'

/** 主催者と決めた金額。通常、早期、レンタル、早期とレンタルの順 */
export const conditions = ['通常', '早期', 'レンタル', '早期と\nレンタル']
export const planned = [
  { kind: 'general', name: '一般', yen: [2000, 1800, 2500, 2300] },
  { kind: 'student', name: '学生', yen: [1000, 900, 1500, 1400] },
  { kind: 'child', name: '高校生以下', yen: [0, 0, 500, 500] },
]
export const fees = {
  file: 'fee.rb',
  // 読者が書き換えたコードでも、12通りの金額を計算して実習の表に渡す。
  after: `%w[${planned.map((p) => p.kind).join(' ')}].each do |kind|
  [[false, false], [true, false], [false, true], [true, true]].each do |early, camera|
    yen = begin
      fee(kind, early:, camera:).inspect
    rescue StandardError => e
      e.class.name
    end
    Look.mark("fact", kind:, yen:)
  end
end`,
  scripts: {
    before: {
      label: '最初のコード',
      ask: '高校生以下が早期に申し込むと、何円になるでしょうか。',
      code: before.trimEnd(),
    },
    added: {
      label: '高校生以下を加える',
      ask: '2か所の if に高校生以下を加えました。決めた金額と違うのは、どの欄でしょうか。',
      code: added.trimEnd(),
    },
    guard: {
      label: '早めに返す',
      ask: '高校生以下かどうかを調べる行は何行目にあるでしょうか。',
      code: earlyReturn.trimEnd(),
    },
    table: {
      label: '表にまとめる',
      ask: '種類によって処理を分ける if は残っているでしょうか。',
      code: table.trimEnd(),
    },
  },
} satisfies ScriptSet

/** 計算した12通りの金額を、決めた金額と並べる。 */
export const prices = ({ events }: Look) =>
  planned.map(({ kind, name, yen }) => ({
    name,
    cells: events
      .filter((e) => e.t === 'fact' && e.kind === kind)
      .map((e, i) => {
        const got = String((e as { yen?: unknown }).yen)
        return { got, plan: yen[i], same: got === String(yen[i]) }
      }),
  }))
/** 失敗したテストの名前と、期待した金額、実際の金額 */
export const failedFees = (way: keyof typeof records.fees) =>
  records.fees[way].failed.map(([name, , text]) => [name, ...text.split('\n').slice(0, 2)].join('\n  ')).join('\n')
export const yenText = (value: string | number) =>
  /^\d+$/.test(String(value)) ? `${Number(value).toLocaleString('ja-JP')}円` : String(value)

export const kinds = {
  file: 'slip.rb',
  watch: true,
  scripts: {
    cases: {
      label: '別々に書く',
      ask: '高校生以下の受付票を作ります。持ち物の欄には何と表示されるでしょうか。',
      code: `PRICES = { "general" => 2000, "student" => 1000,
           "child" => 0 }.freeze

def label(kind)
  case kind
  when "general" then "一般"
  when "student" then "学生"
  when "child" then "高校生以下"
  end
end

def document(kind)
  case kind
  when "general" then "なし"
  when "student" then "学生証"
  end
end

kind = "child"
puts "#{label(kind)}　#{PRICES.fetch(kind)}円"
puts "持ち物　#{document(kind)}"`,
    },
    table: {
      label: '種類ごとに書く',
      ask: '高校生以下の持ち物だけを書き忘れました。何行目で例外が発生するでしょうか。',
      code: `Kind = Data.define(:label, :price, :document)
KINDS = {
  "general" => Kind.new(
    label: "一般", price: 2000, document: "なし"
  ),
  "student" => Kind.new(
    label: "学生", price: 1000, document: "学生証"
  ),
  "child" => Kind.new(
    label: "高校生以下", price: 0
  )
}.freeze

kind = KINDS.fetch("child")
puts "#{kind.label}　#{kind.price}円"
puts "持ち物　#{kind.document}"`,
    },
    classes: {
      label: '計算が違う種類',
      ask: '10人で早期に申し込みます。16行目の kind.fee はどのクラスのメソッドを実行するでしょうか。',
      code: `Personal = Data.define(:label, :price) do
  def fee(people, early:)
    yen = price * people
    early ? yen * 9 / 10 : yen
  end
end
Group = Data.define(:label, :price) do
  def fee(people, early:) = price
end

[
  Personal.new(label: "一般", price: 2000),
  Personal.new(label: "学生", price: 1000),
  Group.new(label: "団体", price: 12000)
].each do |kind|
  yen = kind.fee(10, early: true)
  puts "#{kind.label}　#{yen}円"
end`,
    },
  },
} satisfies ScriptSet

const slip = `puts "持ち物　#{booking.document}"
puts "レンタル　#{booking.camera ? "あり" : "なし"}"`
export const bookings = {
  file: 'booking.rb',
  watch: true,
  scripts: {
    inherit: {
      label: '継承で分ける',
      ask: '青木さんの予約を、学生から一般に変えます。カメラのレンタルは「あり」のままでしょうか。',
      code: `class Booking
  attr_reader :name, :camera
  def initialize(name, camera: false)
    @name, @camera = name, camera
  end
  def document = "なし"
end

class StudentBooking < Booking
  def document = "学生証"
end

booking = StudentBooking.new(
  "青木 葵", camera: true
)
# 学生から一般に変える
booking = Booking.new(booking.name)
${slip}`,
    },
    delegate: {
      label: '種類を持たせる',
      ask: '今度は種類だけを入れ替えます。カメラのレンタルは「あり」のままでしょうか。',
      code: `Kind = Data.define(:label, :document)
GENERAL = Kind.new(label: "一般", document: "なし")
STUDENT = Kind.new(label: "学生", document: "学生証")

class Booking
  attr_reader :name, :camera
  attr_accessor :kind
  def initialize(name, kind, camera: false)
    @name, @kind, @camera = name, kind, camera
  end
  def document = kind.document
end

booking = Booking.new(
  "青木 葵", STUDENT, camera: true
)
# 学生から一般に変える
booking.kind = GENERAL
${slip}`,
    },
    card: {
      label: '表示を分ける',
      ask: '受付の画面では名前に「さん」を付けます。最後の行の booking.name にも「さん」が付くでしょうか。',
      code: `class Booking
  attr_reader :name, :kind, :camera
  def initialize(name, kind, camera: false)
    @name, @kind, @camera = name, kind, camera
  end
end

# 受付の画面に表示する文字列を作る
class BookingCard
  def initialize(booking)
    @booking = booking
  end
  def name = "#{@booking.name} さん"
  def note
    camera = @booking.camera ? "あり" : "なし"
    "#{@booking.kind}、カメラ#{camera}"
  end
end

booking =
  Booking.new("青木 葵", "学生", camera: true)
card = BookingCard.new(booking)
puts "#{card.name}（#{card.note}）"
puts booking.name`,
    },
  },
} satisfies ScriptSet

/** 同じ名前のメソッドが、呼び出すたびにどのクラスで実行されたか。1つのクラスだけなら空になる。initialize はどのクラスにもあるので除く。 */
export function dispatched({ events }: Look): string[][] {
  const calls = returns(events).filter(
    (c, _, all) => c.name !== 'initialize' && all.some((d) => d.name === c.name && d.owner !== c.owner),
  )
  return calls.map((c, i) => [`${i + 1}回目`, `${c.owner} の ${c.name}（${c.line}行目）`, shapeText(c.value)])
}

/** 種類か項目を1つ増やしたときに、変更した場所と行の数 */
export function changed(change: keyof typeof records.kinds, way: 'cases' | 'table' | 'classes') {
  const { places, lines } = records.kinds[change][way]
  return `${places}か所、${lines}行`
}

export type Lint = keyof typeof records.rubocop
export const lints: Record<Lint, { label: string; command: string }> = {
  check: { label: '調べる', command: 'bin/rubocop' },
  safe: { label: '-a で直す', command: 'bin/rubocop -a' },
  all: { label: '-A で直す', command: 'bin/rubocop -A' },
  fixed: { label: '読んで直す', command: 'bin/rubocop' },
  // 記録した出力は、todo を作った後にもう一度調べたときのもの。
  todo: { label: 'todo に記録する', command: 'bin/rubocop --auto-gen-config\n$ bin/rubocop' },
}
export interface Offense {
  line: string
  level: string
  state: string
  cop: string
  text: string
}
/** RuboCopの出力から、指摘の1行目だけを取り出す。 */
export const offenses = (way: Lint): Offense[] =>
  [...records.rubocop[way].output.matchAll(/^\S+?:(\d+):\d+: (\w): \[(\w+)\] (\S+): (.+)$/gm)].map(
    ([, line, level, state, cop, text]) => ({ line, level, state, cop, text }),
  )
/** 使っていない変数の指摘と、コードの抜粋 */
export const uselessLine = records.rubocop.check.output
  .split('\n')
  .filter((_, i, all) => [i, i - 1, i - 2].some((n) => all[n]?.includes('Lint/UselessAssignment')))
  .join('\n')
export function describeLint(way: Lint) {
  const { spec } = records.rubocop[way]
  const fixed = offenses(way).filter((o) => o.state === 'Corrected').length
  const left = offenses(way).length - fixed
  const failed = spec.failed.length
  return [
    fixed ? `${fixed}件を自動で修正し、残りは${left}件です。` : `指摘は${left}件です。`,
    failed ? `テストは${failed}件失敗しました。` : `テストは${spec.total}件とも成功しました。`.replace('1件とも', '1件'),
  ].join('')
}

export type Typing = keyof typeof records.steep
export const typings: Record<Typing, string> = {
  prototype: 'ひな形のまま',
  typed: '型を書く',
  handled: 'nil の場合を書く',
  form: 'フォームの値を渡す',
  converted: '整数に変換する',
}
/** 動かした結果。長い文字列は先頭だけを出し、長さを添える。 */
export function resultText(way: Typing) {
  const { result } = records.steep[way]
  return result.length > 100 ? `${result.slice(0, 25)}…"（${(result.length - 2).toLocaleString('ja-JP')}文字の文字列）` : result
}
export function describeTyping(way: Typing) {
  const { output, result } = records.steep[way]
  const found = output.match(/Detected (\d+)/)?.[1]
  const run = /^\w+Error:/.test(result)
    ? `動かすと ${result.split(':')[0]} が発生します。`
    : result.startsWith('"')
      ? '動かしても例外は発生せず、数字の並んだ文字列が返ります。'
      : `動かすと ${yenText(result)}になります。`
  return `${found ? `Steepが間違いを${found}件見つけました。` : 'Steepは間違いを見つけていません。'}${run}`
}
