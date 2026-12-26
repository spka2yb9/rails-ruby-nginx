import type { ScriptSet } from './look'

/** at(19) は、2027年8月21日19時（日本時間）の Time を返す。 */
const at = `def at(hour, min = 0) = Time.new(2027, 8, 21, hour, min, 0, '+09:00')
class Time
  def look = strftime('%H:%M')
end`

const calculate = `  hours = (ends_at - starts_at) / 3600
  "開催時間 #{hours.to_i}時間"
end`

export const durations = {
  file: 'duration.rb',
  before: at,
  watch: true,
  scripts: {
    position: {
      label: '順番で渡す',
      ask: '19時から21時までのイベントです。何時間と表示されるでしょうか。',
      code: `def duration(starts_at, ends_at)
${calculate}

starts_at = at(19)
ends_at = at(21)
puts duration(ends_at, starts_at)`,
    },
    keyword: {
      label: '名前で渡す',
      ask: '終了時刻を先に書いています。何時間と表示されるでしょうか。',
      code: `def duration(starts_at:, ends_at:)
${calculate}

puts duration(ends_at: at(21), starts_at: at(19))`,
    },
    omitted: {
      label: '1つ省く',
      ask: 'ends_at を渡さないと、何が起きるでしょうか。',
      code: `def duration(starts_at:, ends_at:)
${calculate}

puts duration(starts_at: at(19))`,
    },
    fallback: {
      label: 'デフォルト値',
      ask: '今度も ends_at を渡していません。何時間と表示されるでしょうか。',
      code: `def duration(starts_at:, ends_at: starts_at + 7200)
${calculate}

puts duration(starts_at: at(19))`,
    },
    swapped: {
      label: '値が逆',
      ask: '名前を付けて渡せば、値を入れ間違えても気づけるでしょうか。',
      code: `def duration(starts_at:, ends_at:)
${calculate}

puts duration(starts_at: at(21), ends_at: at(19))`,
    },
    struct: {
      label: 'Struct',
      ask: '終了時刻を渡し忘れています。何行目で止まるでしょうか。',
      code: `Period = Struct.new(:starts_at, :ends_at)

period = Period.new(at(19))
p period.ends_at
seconds = period.ends_at - period.starts_at
puts seconds / 3600`,
    },
    data: {
      label: 'Data',
      ask: '1行目だけを Data に変えました。今度は何行目で止まるでしょうか。',
      code: `Period = Data.define(:starts_at, :ends_at)

period = Period.new(at(19))
p period.ends_at
seconds = period.ends_at - period.starts_at
puts seconds / 3600`,
    },
    checked: {
      label: '作るときに確認',
      ask: '最後の行では、開始と終了を逆に渡しています。何が表示されるでしょうか。',
      code: `Period = Data.define(:starts_at, :ends_at) do
  def initialize(starts_at:, ends_at:)
    if ends_at <= starts_at
      raise ArgumentError, "終了が開始以前です"
    end
    super
  end

  def hours = (ends_at - starts_at) / 3600
end

puts Period.new(at(19), at(21)).hours
puts Period.new(at(21), at(19)).hours`,
    },
  },
} satisfies ScriptSet

const reader = `class Period
  attr_reader :starts_at, :ends_at

  def initialize(starts_at, ends_at)
    @starts_at = starts_at
    @ends_at = ends_at
  end`
const compared = `
  def ==(other)
    other.is_a?(Period) &&
      starts_at == other.starts_at &&
      ends_at == other.ends_at
  end`
const pair = `a = Period.new(at(19), at(21))
b = Period.new(at(19), at(21))`
/** 同じ値の2つの Period に対して実行する式 */
export const questions = ['a == b', 'a.equal?(b)', 'a.eql?(b)', 'a.hash == b.hash', '[a, b].uniq.size', '{ a => "受付1" }[b]']

export const equality = {
  file: 'period.rb',
  before: at,
  after: `${JSON.stringify(questions)}.each { |code| Look.mark('fact', code:, value: eval(code, binding).inspect) }`,
  scripts: {
    plain: {
      label: '通常のクラス',
      ask: 'a と b はどちらも19時から21時です。a == b は true になるでしょうか。',
      code: `${reader}
end

${pair}`,
    },
    equal: {
      label: '== を定義',
      ask: '== を定義すると、表の6つの結果のうちどれが変わるでしょうか。',
      code: `${reader}
${compared}
end

${pair}`,
    },
    hash: {
      label: 'eql? と hash も定義',
      ask: 'uniq とハッシュのキーの結果は変わるでしょうか。',
      code: `${reader}
${compared}
  alias eql? ==
  def hash = [starts_at, ends_at].hash
end

${pair}`,
    },
    data: {
      label: 'Data',
      ask: '何も定義しなくても、同じ値として扱われるでしょうか。',
      code: `Period = Data.define(:starts_at, :ends_at)

${pair}`,
    },
  },
} satisfies ScriptSet

export const overlaps = {
  file: 'overlap.rb',
  before: at,
  scripts: {
    closed: {
      label: '.. で終わりを含む',
      ask: '21時に終わるイベントと、21時に始まるイベントです。重なると判定されるでしょうか。',
      code: `stars = at(19)..at(21)
moon = at(21)..at(22)
p stars.overlap?(moon)
p stars.cover?(at(21))`,
    },
    open: {
      label: '... で終わりを除く',
      ask: '点を1つ増やしました。2つの結果はどう変わるでしょうか。',
      code: `stars = at(19)...at(21)
moon = at(21)...at(22)
p stars.overlap?(moon)
p stars.cover?(at(21))`,
    },
    period: {
      label: 'Period にまとめる',
      ask: '月を撮る会を20時30分から始めます。重なると判定されるでしょうか。',
      code: `Period = Data.define(:starts_at, :ends_at) do
  def range = starts_at...ends_at
  def overlap?(other) = range.overlap?(other.range)
end

stars = Period.new(at(19), at(21))
moon = Period.new(at(20, 30), at(22))
p stars.overlap?(moon)`,
    },
    min: {
      label: 'min を呼び出す',
      ask: '5行目は開始時刻、6行目は Period を比べています。どちらも比べられるでしょうか。',
      code: `Period = Data.define(:starts_at, :ends_at)

stars = Period.new(at(19), at(21))
moon = Period.new(at(21), at(22))
p stars.starts_at <=> moon.starts_at
p [moon, stars].min == stars`,
    },
    start: {
      label: '開始だけで比べる',
      ask: '終了時刻が違う2つの時間帯は、== で比べると同じになるでしょうか。',
      code: `Period = Data.define(:starts_at, :ends_at) do
  include Comparable
  def <=>(other) = starts_at <=> other.starts_at
end

stars = Period.new(at(19), at(21))
long = Period.new(at(19), at(22))
p stars == long
p [stars, long].uniq.size`,
    },
    both: {
      label: '開始と終了で比べる',
      ask: '終了時刻も比べるように変えました。== の結果は変わるでしょうか。',
      code: `Period = Data.define(:starts_at, :ends_at) do
  include Comparable
  def <=>(other)
    [starts_at, ends_at] <=>
      [other.starts_at, other.ends_at]
  end
end

stars = Period.new(at(19), at(21))
long = Period.new(at(19), at(22))
p stars == long
p stars < long`,
    },
  },
} satisfies ScriptSet

export const frozen = {
  file: 'options.rb',
  before: at,
  after: `Look.mark('fact', items: Look.shape(ITEMS)) if defined?(ITEMS)`,
  watch: true,
  scripts: {
    grow: {
      label: '定数に追加',
      ask: '画面を3回表示したときと同じように、options を3回呼び出します。3回とも同じ選択肢になるでしょうか。',
      code: `ITEMS = ["双眼鏡", "三脚"]

def options
  items = ITEMS
  items << "その他"
end

3.times { p options }`,
    },
    freeze: {
      label: 'freeze',
      ask: '1行目に freeze を付けました。何行目で止まるでしょうか。',
      code: `ITEMS = ["双眼鏡", "三脚"].freeze

def options
  items = ITEMS
  items << "その他"
end

3.times { p options }`,
    },
    plus: {
      label: '+ で足す',
      ask: '3回とも同じ選択肢になるでしょうか。定数の配列は変わるでしょうか。',
      code: `ITEMS = ["双眼鏡", "三脚"].freeze

def options
  ITEMS + ["その他"]
end

3.times { p options }
p ITEMS`,
    },
    dup: {
      label: 'dup',
      ask: 'コピーした配列の文字列に書き足すと、定数の配列の文字列も変わるでしょうか。',
      code: `ITEMS = ["双眼鏡", "三脚"].freeze

items = ITEMS.dup
items << "その他"
items.first << "（貸出中）"
p items
p ITEMS`,
    },
    comment: {
      label: 'frozen_string_literal',
      ask: '1行目にコメントを足しました。何行目で止まるでしょうか。',
      code: `# frozen_string_literal: true
ITEMS = ["双眼鏡", "三脚"].freeze

items = ITEMS.dup
items << "その他"
items.first << "（貸出中）"
p ITEMS`,
    },
    with: {
      label: 'Data の with',
      ask: '終了時刻を22時に変えた後、stars の終了時刻は何時でしょうか。',
      code: `Period = Data.define(:starts_at, :ends_at)

stars = Period.new(at(19), at(21))
longer = stars.with(ends_at: at(22))
puts longer.ends_at.hour
puts stars.ends_at.hour
stars.ends_at = at(22)`,
    },
  },
} satisfies ScriptSet
