import { expect, it } from 'vitest'
import * as w from '../src/labs/growth/words'
import { prose } from './ruby'

const text = prose('src/chapters/growth/Words.tsx')
const { pages, build, patterns, small, resized, stopword } = w.wordData

it('LIKE は見つからない語ほど多くの行を読み、全文検索は見つかった行をすべて読む', () => {
  expect(w.wordData.total).toBe(50_000)
  expect(pages.name.土星).toMatchObject({ found: 0, seventh: false, rows: 50_000 })
  expect(pages.both.土星).toMatchObject({ found: 373, seventh: true, rows: 2836, key: 'index_events_on_starts_at' })
  expect(pages.both.天文).toMatchObject({ found: 0, rows: 50_000 })
  expect(pages.words.天文).toMatchObject({ found: 0, rows: 0 })
  for (const word of w.pageWords) {
    const [like, full] = [pages.both[word.value], pages.words[word.value]]
    expect(full.found).toBe(like.found)
    expect(full.rows).toBe(full.found)
  }
  // 多くのイベントに含まれる語では、LIKE のほうが速い
  expect(pages.both.会場.rows).toBeLessThan(100)
  expect(pages.words.会場.ms).toBeGreaterThan(20 * pages.both.会場.ms)
  expect(pages.words.天文.ms).toBeLessThan(pages.both.天文.ms / 20)
  // 「見つからない文字でも0.2秒もかからない」
  expect(pages.both.天文.ms).toBeLessThan(200)
  expect(Object.values(patterns).map((p) => p.type)).toEqual(['range', 'ALL', 'ALL'])
  expect(patterns['%天体%'].rows).toBe(50_000)
})

it('検索のSQLを、条件と並び順で改行する', () => {
  expect(w.pageSql('both', '土星')).toBe(
    "SELECT * FROM events\nWHERE (title LIKE '%土星%'\nOR description LIKE '%土星%')\nORDER BY starts_at DESC, id DESC LIMIT 20",
  )
  expect(w.pageSql('words', '天文')).toContain(`AGAINST('"天文"' IN BOOLEAN MODE)`)
})

it('FULLTEXTインデックスを追加している間、書き込みと行ロックは待ち、読み取りは待たない', () => {
  for (const waited of [build.lock, build.write]) expect(waited).toBeGreaterThan(build.ms / 2)
  expect(build.read).toBeLessThan(build.ms / 5)
  expect(build.refused).toContain('Try LOCK=SHARED')
  expect(w.wordData.schema[0]).not.toContain('ngram')
  expect(w.wordData.structure[0]).toContain('WITH PARSER `ngram`')
  expect(w.wordData.copies).toEqual({ schema: 0, structure: 1 })
})

it('登録された語は、文字の分け方とストップワードから説明できる', () => {
  for (const { value } of w.kinds)
    for (const title of w.wordData.titles)
      expect(small[value].tokens[title]).toEqual(w.tokensOf(title, value).filter((t) => t.kept).map((t) => t.text))
  expect(small.default.tokens.夜の天体観測会).toEqual(['夜の', 'の天', '天体', '体観', '観測', '測会'])
})

it('検索語と書き方、インデックスの設定で、見つかるイベントが変わる', () => {
  const said = (input: string, shape: w.Shape, kind: w.Kind) => w.describeTitles(input, shape, kind)[0]
  expect(said('星', 'quoted', 'default')).toBe('「流星群の観測会」、「星空観察会」、「夏の流れ星」が見つかりません。')
  expect(said('星', 'star', 'default')).toBe('「夏の流れ星」が見つかりません。')
  expect(said('AI', 'quoted', 'default')).toBe('「AI入門」が見つかりません。')
  expect(said('AI', 'quoted', 'all')).toBe('「Rails勉強会」も見つかりました。')
  expect(said('Rails', 'quoted', 'default')).toBe('「Bells演奏会」も見つかりました。')
  expect(said('Rails', 'quoted', 'all')).toBe('「Rails勉強会」だけが見つかりました。')
  expect(said('天体観測会', 'natural', 'all')).toBe('「流星群の観測会」も見つかりました。')
  expect(said('天体観測会', 'plain', 'all')).toBe('「夜の天体観測会」だけが見つかりました。')
  expect(said('(天体', 'plain', 'all')).toBe('「夜の天体観測会」が見つかりません。')
  expect(said('(天体', 'quoted', 'all')).toBe('「夜の天体観測会」だけが見つかりました。')
  expect(said('C++', 'quoted', 'all')).toBe('「C++勉強会」が見つかりません。')
  expect(said('京都', 'quoted', 'all')).toBe('「東京都の歴史を歩く」が見つかりました。')
  // 設定を変えても作成済みのインデックスは変わらず、作成した後の行にも作成したときの設定が使われる
  expect(stopword.default).toEqual({ now: 'OFF', found: [] })
  expect(stopword.all.found).toContain('AI相談会')
  expect(stopword.same_definition).toBe(true)
  // Event.matching は、7つの入力のどれでも必要なイベントを見つける
  expect(w.wordData.matching).toMatchObject({
    天体観測会: ['夜の天体観測会'],
    星: ['流星群の観測会', '星空観察会', '夏の流れ星'],
    Rails: ['Rails勉強会'],
    'C++': ['C++勉強会'],
    '(天体': ['夜の天体観測会'],
    '星　観察': ['星空観察会'],
  })
})

it('ngram_token_size を変えて再起動すると、作り直すまで1件も見つからない', () => {
  expect(resized).toEqual({
    before: { size: 2, one: 0, two: 1 },
    restarted: { size: 1, one: 0, two: 0 },
    rebuilt: { size: 1, one: 3, two: 1 },
  })
  expect(w.wordData.single.pages.会場.ms).toBeGreaterThan(pages.words.会場.ms)
  expect(w.wordData.uncommitted).toEqual({ match: 0, like: 1 })
  expect(w.wordData.committed).toEqual({ match: 1, like: 1 })
  expect(w.wordData.either.rows).toBe(50_000)
})

it('照合順序だけでは7組すべてを期待どおりにできず、表記をそろえると期待どおりになる', () => {
  for (const { value: rule } of w.rules)
    for (const { value: comparison } of w.comparisons) {
      const fits = w.spellingRows(rule, comparison).every((r) => r.fit)
      expect(fits).toBe(rule === 'normalized')
      expect(w.describeSpelling(rule, comparison)[1]).toBe(fits ? 'good' : 'bad')
    }
  const hits = (rule: w.Rule, comparison: w.Comparison) => w.spellingRows(rule, comparison).filter((r) => r.hit).map((r) => r.input)
  expect(hits('utf8mb4_0900_ai_ci', 'like')).not.toContain('ガイド')
  expect(hits('utf8mb4_0900_ai_ci', 'equal')).toContain('ガイド')
  expect(hits('utf8mb4_ja_0900_as_cs', 'like')).toEqual(['ばら', 'カメラ', 'AI'])
  expect(hits('utf8mb4_bin', 'like')).toEqual([])
  expect(w.describeSpelling('utf8mb4_bin', 'like')[0]).toContain('見つけたい5組が1組も見つかりません')
  const { found, bypassed, missing, changed } = w.spellingData
  expect(found['天文　望遠鏡']).toEqual(['夜の天体観測会'])
  expect(bypassed).toEqual({ 昼の: [], 夜の: ['昼の天体観測会'] })
  expect(missing).toEqual([7, 8, 12])
  expect(changed.髙橋).toBe('髙橋')
})

it('検索エンジンの内容は、対策がないと前の名前のまま残る', () => {
  for (const { value: scene } of w.scenes) {
    expect(w.describeSync(scene, 'off')[1]).toBe('bad')
    expect(w.describeSync(scene, 'on')[1]).toBe('good')
    for (const guard of ['off', 'on'] as const)
      for (const beat of w.syncBeats(scene, guard)) expect(beat.lane).toBeLessThan(w.syncLanes[scene].length)
  }
  const { stopped, order, compared, destroyed, ranking, fresh, load, memory, kuromoji } = w.indexData
  expect(stopped.direct.error).toBe('Faraday::ConnectionFailed')
  expect([stopped.job.first, stopped.job.between, stopped.job.second]).toEqual(['retry', w.oldName, 'done'])
  expect(order.version.refused).toBe('[409] version_conflict_engine_exception')
  expect(compared).toEqual({ missing: [101], extra: [21], old: [7] })
  expect(destroyed).toEqual({ before: true, after: false })
  expect(ranking.score).toEqual({ true: 20 })
  expect(fresh).toEqual({ before: 0, after: 1 })
  expect(load.count).toBe(50_000)
  expect(kuromoji).toContain('kuromoji')
  // 「約1GBのメモリ」
  const gib = parseFloat(memory) / (memory.endsWith('MiB') ? 1024 : 1)
  expect(gib).toBeGreaterThan(0.9)
  expect(gib).toBeLessThan(1.15)
})

it('イベントが増えると LIKE の時間が延び、これから開くイベントに絞れば短く終わる', () => {
  const total = (size: w.Size, range: w.Range, word: w.PageWord, way: w.Way) => {
    const { ms, count } = w.costOf(size, range, word, way)
    return ms + count
  }
  expect(total('500000', 'all', '天文', 'like')).toBeGreaterThan(5 * total('50000', 'all', '天文', 'like'))
  expect(total('500000', 'upcoming', '天文', 'like')).toBeLessThan(total('500000', 'all', '天文', 'like') / 5)
  expect(total('50000', 'upcoming', '天文', 'like')).toBeLessThan(100)
  expect(w.costOf('500000', 'upcoming', '天文', 'like').rows).toBe(w.growthData.sizes['500000'].upcoming)
  expect(w.wordData.title_first).toMatchObject({ shown: 20, rows: w.wordData.upcoming })
  expect(w.wordData.title_first.ms).toBeLessThan(100)
})

it('本文に書いた数字は、記録と一致する', () => {
  expect(text).toContain('5万行をすべて読みました')
  expect(text).toContain('7組すべてが期待どおりになりました')
  expect(w.spellingData.pairs.filter((p) => p[3])).toHaveLength(5)
  expect(text).toContain('同じ語として見つけたい5組と、別の語として扱いたい2組')
  expect(text).toContain('名前の違う9件のイベント')
  expect(w.titleRows('星', 'quoted', 'default')).toHaveLength(9)
})
