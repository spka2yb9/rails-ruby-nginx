import records from '../../../examples/outcomes/records.json'
import type { Look, ScriptSet } from './look'

export const outcomes = {
  file: 'reserve.rb',
  watch: true,
  scripts: {
    false: {
      label: 'false を返す',
      ask: '名前が空で、席は2つ空いています。画面には何と表示されるでしょうか。',
      code: `def reserve(name, seats)
  return false if name.empty?
  return false if seats.zero?
  true
end

if reserve("", 2)
  puts "申し込みました"
else
  puts "満席です"
end`,
    },
    ignored: {
      label: '戻り値を使わない',
      ask: '席は0です。「申し込みました」と表示されるでしょうか。',
      code: `ROSTER = ["伊藤"]

def reserve(name, seats)
  return false if name.empty?
  return false if seats.zero?
  ROSTER << name
  true
end

reserve("青木 葵", 0)
puts "申し込みました"
p ROSTER`,
    },
    nil: {
      label: 'nil を返す',
      ask: '会員ID 3の会員はいません。何行目で例外が発生するでしょうか。',
      code: `MEMBERS = {1 => "伊藤", 2 => "青木 葵"}

def member_name(id) = MEMBERS[id]
def label(name) = name + "さん"

name = member_name(3)
puts "名札を作ります"
puts label(name)`,
    },
    fetch: {
      label: 'fetch で探す',
      ask: '3行目を fetch に変えました。今度は何行目で例外が発生するでしょうか。',
      code: `MEMBERS = {1 => "伊藤", 2 => "青木 葵"}

def member_name(id) = MEMBERS.fetch(id)
def label(name) = name + "さん"

name = member_name(3)
puts "名札を作ります"
puts label(name)`,
    },
    raise: {
      label: '例外を発生させる',
      ask: '席は0です。「申し込みました」と表示されるでしょうか。',
      code: `ROSTER = ["伊藤"]

def reserve(name, seats)
  raise ArgumentError, "名前が空です" if name.empty?
  raise "満席です" if seats.zero?
  ROSTER << name
end

reserve("青木 葵", 0)
puts "申し込みました"`,
    },
  },
} satisfies ScriptSet

const broken = `class Conflict < StandardError; end

def reserve(name, seats)
  raise Conflict if seats.zero?
  "#{name.strp}さんの予約"
end
`
export const rescues = {
  file: 'reserve.rb',
  scripts: {
    broad: {
      label: 'rescue => e',
      ask: '席は2つ空いています。画面には何と表示されるでしょうか。',
      code: `${broken}
begin
  puts reserve("青木 葵", 2)
rescue => e
  puts "満席です"
end`,
    },
    narrow: {
      label: 'rescue Conflict',
      ask: '受け取る例外を Conflict だけにしました。何が起きるでしょうか。',
      code: `${broken}
begin
  puts reserve("青木 葵", 2)
rescue Conflict
  puts "満席です"
end`,
    },
    ancestors: {
      label: '継承を調べる',
      ask: 'Conflict と NoMethodError の両方に出てくるクラスはどれでしょうか。',
      code: `class Conflict < StandardError; end

errors = [Conflict, NoMethodError, Interrupt]
errors.each do |error|
  p error.ancestors - Object.ancestors
end`,
    },
    reason: {
      label: '理由を渡す',
      ask: '青木さんはすでに予約しています。画面には何と表示されるでしょうか。',
      code: `class Conflict < StandardError
  attr_reader :reason
  def initialize(reason)
    @reason = reason
    super("受け付けられません（#{reason}）")
  end
end

def reserve(name, roster)
  taken = roster.include?(name)
  raise Conflict, :already_booked if taken
  raise Conflict, :full if roster.size >= 3
end

TEXTS = {full: "満席です",
  already_booked: "すでに予約しています"}
begin
  reserve("青木 葵", ["青木 葵", "伊藤", "森"])
rescue Conflict => e
  puts TEXTS.fetch(e.reason)
end`,
    },
    cause: {
      label: '別の例外に変える',
      ask: '会場から届いた席数が全角の数字でした。元の例外の内容は残るでしょうか。',
      code: `class VenueError < StandardError; end

def seats_from(text)
  Integer(text)
rescue ArgumentError
  raise VenueError, "会場の席数を読み取れません"
end

begin
  seats_from("３席")
rescue VenueError => e
  puts e.message
  puts e.cause.class
  puts e.cause.message
end`,
    },
    retry: {
      label: 'retry',
      ask: '何回目で終わるでしょうか。最後に例外は残るでしょうか。',
      code: `def send_mail = raise(IOError, "接続できません")

tries = 0
begin
  tries += 1
  puts "#{tries}回目"
  send_mail
rescue IOError
  retry if tries < 3
  raise
end`,
    },
  },
} satisfies ScriptSet

/** 表示する言語を持つ小さなサイト。言語が変わった行を記録する。 */
const site = `module Site
  @locale = :ja
  TITLES = {ja: "夜の天体観測会", en: "Star Party"}.freeze
  class << self
    attr_reader :locale
    def locale=(value)
      line = caller_locations.find { |l| l.path == "roster.rb" }&.lineno
      Look.mark("fact", line:, locale: value)
      @locale = value
    end
    def title = TITLES[locale]
  end
end`
const asking = `
begin
  puts english_roster(["Ito", nil])
rescue NoMethodError
  puts "名簿を作れませんでした"
end
puts Site.title`
export const cleanups = {
  file: 'roster.rb',
  before: site,
  scripts: {
    leak: {
      label: '最後に戻す',
      ask: '名前が nil の人がいて、4行目で例外が発生します。最後の行は何語で表示されるでしょうか。',
      code: `def english_roster(names)
  Site.locale = :en
  lines = [Site.title]
  names.each { |name| lines << name.upcase }
  Site.locale = :ja
  lines
end
${asking}`,
    },
    ensure: {
      label: 'ensure で戻す',
      ask: '言語を戻す行を ensure の後に移しました。最後の行は何語で表示されるでしょうか。',
      code: `def english_roster(names)
  Site.locale = :en
  lines = [Site.title]
  names.each { |name| lines << name.upcase }
  lines
ensure
  Site.locale = :ja
end
${asking}`,
    },
    yield: {
      label: 'ブロックを受け取る',
      ask: '9行目のブロックは英語で実行されます。10行目は何語で表示されるでしょうか。',
      code: `def with_locale(locale)
  before = Site.locale
  Site.locale = locale
  yield
ensure
  Site.locale = before
end

puts with_locale(:en) { Site.title }
puts Site.title`,
    },
    order: {
      label: '実行される順番',
      ask: 'return の後でも、ensure の中は実行されるでしょうか。',
      code: `def reserve(seats)
  raise "満席です" if seats.zero?
  puts "席を確保しました"
  return "成功"
rescue RuntimeError
  puts "席がありません"
  return "失敗"
ensure
  puts "記録しました"
end

puts reserve(1)
puts reserve(0)`,
    },
  },
} satisfies ScriptSet

const booking = `Booked = Data.define(:number)
Refused = Data.define(:reason)

def reserve(name, roster, closed: false)
  taken = roster.include?(name)
  return Refused.new(:closed) if closed
  return Refused.new(:already_booked) if taken
  return Refused.new(:full) if roster.size >= 3
  Booked.new(roster.size + 1)
end
`
const matching = `case result
in Booked(number:)
  puts "予約番号は#{number}です"
in Refused(reason: :full)
  puts "満席です"
in Refused(reason: :already_booked)
  puts "すでに予約しています"
end`
export const results = {
  file: 'reserve.rb',
  scripts: {
    booked: {
      label: '成功',
      ask: '伊藤さんと森さんが予約しています。青木さんの結果はどの in に進むでしょうか。',
      code: `${booking}
result = reserve("青木 葵", ["伊藤", "森"])
${matching}`,
    },
    full: {
      label: '満席',
      ask: '3人が予約しています。どの in に進むでしょうか。',
      code: `${booking}
result = reserve("青木 葵", ["伊藤", "森", "小林"])
${matching}`,
    },
    if: {
      label: 'if で締め切り後',
      ask: '締め切り後の申し込みです。画面には何と表示されるでしょうか。',
      code: `${booking}
result = reserve("青木 葵", ["伊藤"], closed: true)
if result.is_a?(Booked)
  puts "予約番号は#{result.number}です"
elsif result.reason == :full
  puts "満席です"
else
  puts "すでに予約しています"
end`,
    },
    in: {
      label: 'in で締め切り後',
      ask: '同じ申し込みを case と in で分けます。何が起きるでしょうか。',
      code: `${booking}
result = reserve("青木 葵", ["伊藤"], closed: true)
${matching}`,
    },
  },
} satisfies ScriptSet

const languages: Record<string, string> = { ja: '日本語', en: '英語' }
/** 例外の発生と受け取り、表示する言語の変更を、起きた順に「行」と「内容」で並べる。 */
export function journal({ events, error }: Look, code: string): string[][] {
  const lines = code.split('\n')
  const rows = events.flatMap((e) => {
    if (e.t === 'raise')
      return [e.again ? [`${e.again}行目`, `${e.name} をもう一度発生させる`] : [`${e.line}行目`, `${e.name} が発生`]]
    // 記録される行は rescue の次の行のこともあるので、さかのぼって rescue と書かれた行を探す。
    if (e.t === 'rescue')
      return [[`${lines.findLastIndex((l, i) => i < e.line && /\brescue\b/.test(l)) + 1}行目`, `rescue が ${e.name} を受け取る`]]
    if (e.t === 'fact') return [[`${e.line}行目`, `言語を${languages[String(e.locale)] ?? e.locale}に変える`]]
    return []
  })
  return error && rows.length ? [...rows, ['', '受け取る rescue がないので終了']] : rows
}

export type Way = keyof typeof records.transfers
export const ways: Record<Way, string> = {
  with_false: 'false を返す',
  with_rollback: 'Rollback を発生させる',
  with_error: 'Conflict を発生させる',
  check_first: '先に満席かを確認する',
}
/** 画面の表示と、元の予約のステータスを比べる。 */
export function describeTransfer(way: Way) {
  const { message, table } = records.transfers[way]
  return `画面には「${message}」と表示されました。元の予約は${table === 'cancelled' ? 'キャンセル済みになりました。' : '予約中のままです。'}`
}
