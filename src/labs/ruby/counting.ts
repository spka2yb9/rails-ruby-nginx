import type { ScriptSet } from './look'

/** 第33章の実習で使う、練習用の名簿。Reservation は予約のモデルの代わり。 */
const roster = `Reservation = Struct.new(:id, :name, :note) do
  def inspect = "#<Reservation #{name}>"
  def look = "#{name}（#{note || 'nil'}）"
end
roster = [
  ['伊藤', '双眼鏡を借りたい'], ['青木 葵', '双眼鏡を借りたい'], ['森', nil], ['小林', nil],
  ['佐藤', '双眼鏡'], ['高橋', '三脚を借りたい'], ['中村', '双眼鏡を借りたい'], ['山本', nil],
  ['加藤', '双眼鏡を借りたい'], ['吉田', nil],
].map.with_index(1) { |(name, note), id| Reservation.new(id, name, note) }`

export const summaries = {
  file: 'roster.rb',
  before: roster,
  watch: true,
  scripts: {
    each: {
      label: 'each',
      ask: 'count は最後にいくつになるでしょうか。',
      code: `count = 0
roster.each do |r|
  count += 1 if r.note == "双眼鏡を借りたい"
end
puts count`,
    },
    count: {
      label: 'count',
      ask: 'ブロックは、1人ごとにどんな値を返すでしょうか。',
      code: `count = roster.count do |r|
  r.note == "双眼鏡を借りたい"
end
puts count`,
    },
    select: {
      label: 'select と map',
      ask: '1行目と4行目のブロックは、それぞれ何回実行されるでしょうか。',
      code: `borrowers = roster.select do |r|
  r.note == "双眼鏡を借りたい"
end
names = borrowers.map { |r| r.name }
p names
p borrowers.map(&:name)`,
    },
    missing: {
      label: '{} に足す',
      ask: '1人目の伊藤さんを数えるとき、counts[r.note] は何を返すでしょうか。',
      code: `counts = {}
roster.each do |r|
  counts[r.note] += 1
end
p counts`,
    },
    zero: {
      label: 'Hash.new(0)',
      ask: '10人のメモは、何種類に分かれるでしょうか。',
      code: `counts = Hash.new(0)
roster.each do |r|
  counts[r.note] += 1
end
p counts`,
    },
    tally: {
      label: 'tally',
      ask: 'Hash.new(0) を使った書き方と、同じハッシュになるでしょうか。',
      code: `notes = roster.map { |r| r.note }
p notes.tally`,
    },
    group: {
      label: 'group_by',
      ask: 'メモごとに、人数の代わりに名前を並べるには、どうすればよいでしょうか。',
      code: `groups = roster.group_by { |r| r.note }
names = groups.transform_values do |list|
  list.map { |r| r.name }
end
p names`,
    },
    object: {
      label: 'each_with_object',
      ask: 'メモが空欄の4人は、結果に入るでしょうか。',
      code: `counts = roster
  .each_with_object(Hash.new(0)) do |r, h|
    next if r.note.nil?
    h[r.note] += 1
  end
p counts`,
    },
  },
} satisfies ScriptSet

export const teams = {
  file: 'teams.rb',
  before: roster,
  watch: true,
  scripts: {
    slice: {
      label: 'each_slice(3)',
      ask: '10人を each_slice(3) で分けると、班はいくつできるでしょうか。',
      code: `teams = roster.each_slice(3).to_a
teams.each_with_index do |team, i|
  puts "#{i + 1}班 #{team.size}人"
end`,
    },
    turn: {
      label: '順番に入れる',
      ask: '5人目の佐藤さんは、何班に入るでしょうか。',
      code: `teams = Array.new(3) { [] }
roster.each_with_index do |r, i|
  teams[i % 3] << r
end
teams.each_with_index do |team, i|
  puts "#{i + 1}班 #{team.size}人"
end`,
    },
    shared: {
      label: 'Array.new(3, [])',
      ask: '変えたのは1行目だけです。1班は何人になるでしょうか。',
      code: `teams = Array.new(3, [])
roster.each_with_index do |r, i|
  teams[i % 3] << r
end
teams.each_with_index do |team, i|
  puts "#{i + 1}班 #{team.size}人"
end`,
    },
    split: {
      label: 'partition',
      ask: '双眼鏡を借りる5人は、3つの班に何人ずつ入るでしょうか。',
      code: `borrow, others = roster.partition do |r|
  r.note.to_s.include?("双眼鏡")
end
teams = Array.new(3) { [] }
(borrow + others).each_with_index do |r, i|
  teams[i % 3] << r
end
teams.each_with_index do |team, i|
  count = team.count { |r| borrow.include?(r) }
  puts "#{i + 1}班 #{team.size}人、双眼鏡 #{count}人"
end`,
    },
    shift: {
      label: 'shift',
      ask: '1班を決めた後、名簿の人数は何人と表示されるでしょうか。',
      code: `def first_team(list)
  list.shift(4)
end

puts "参加者 #{roster.size}人"
puts "1班 #{first_team(roster).size}人"
puts "参加者 #{roster.size}人"`,
    },
    first: {
      label: 'first',
      ask: '2行目を shift から first に変えました。最後の人数はどう変わるでしょうか。',
      code: `def first_team(list)
  list.first(4)
end

puts "参加者 #{roster.size}人"
puts "1班 #{first_team(roster).size}人"
puts "参加者 #{roster.size}人"`,
    },
    uniq: {
      label: 'uniq!',
      ask: '5行目と6行目は、それぞれ何人と表示されるでしょうか。',
      code: `def headcount(names)
  names.uniq!.size
end

puts headcount(["伊藤", "森", "伊藤"])
puts headcount(["伊藤", "森"])`,
    },
    sort: {
      label: 'sort_by',
      ask: '名前の順に並べ替えると、先頭は誰になるでしょうか。',
      code: `sorted = roster.sort_by { |r| r.name }
p sorted.map(&:name)`,
    },
  },
} satisfies ScriptSet

/** 会員IDの代わりに、比べた回数とハッシュ値を計算した回数を数えるオブジェクトを使う。 */
const counted = `class CountedId
  COUNT = Hash.new(0)
  def initialize(id) = @id = id
  def value = @id
  def ==(other) = (COUNT[:compare] += 1) && @id == other.value
  alias eql? ==
  def hash = (COUNT[:hash] += 1) && @id.hash
end
Visit = Struct.new(:account_id, :note)
def borrowed?(visit) = (CountedId::COUNT[:block] += 1) && visit.note == '双眼鏡'`
const measure = `[10, 100, 500].each do |size|
  roster = (1..size).map { |n| Visit.new(CountedId.new(n)) }
  past = (1..size).map { |n| CountedId.new(n * 3) }
  visits = (1..size).map { |n| Visit.new(CountedId.new(n), n % 5 == 3 ? '双眼鏡' : nil) }
  CountedId::COUNT.clear
  found = respond_to?(:repeaters, true) ? repeaters(roster, past) : first_two(visits)
  Look.mark('fact', size:, found: found.size, **CountedId::COUNT)
end`

export const lookups = {
  file: 'lookup.rb',
  before: counted,
  after: measure,
  scripts: {
    array: {
      label: '配列の include?',
      ask: '人数が100人から500人になると、比べる回数は何倍になるでしょうか。',
      code: `def repeaters(roster, past)
  roster.select do |r|
    past.include?(r.account_id)
  end
end`,
    },
    set: {
      label: 'Set の include?',
      ask: '2行目を加えると、500人のときに == で比べる回数は何回になるでしょうか。',
      code: `def repeaters(roster, past)
  ids = past.to_set
  roster.select do |r|
    ids.include?(r.account_id)
  end
end`,
    },
    inside: {
      label: '繰り返しの中で to_set',
      ask: 'Set を使っているのに、配列より遅くなることはあるでしょうか。',
      code: `def repeaters(roster, past)
  roster.select do |r|
    past.to_set.include?(r.account_id)
  end
end`,
    },
    eager: {
      label: 'select と first(2)',
      ask: '最初の2件だけが必要なとき、ブロックは何回実行されるでしょうか。',
      code: `def first_two(visits)
  visits
    .select { |v| borrowed?(v) }
    .first(2)
end`,
    },
    lazy: {
      label: 'lazy を付ける',
      ask: '2行目に lazy を加えました。ブロックは何回実行されるでしょうか。',
      code: `def first_two(visits)
  visits.lazy
    .select { |v| borrowed?(v) }
    .first(2)
end`,
    },
  },
} satisfies ScriptSet
