import words from '../../../examples/event_words/records.json'
import spelling from '../../../examples/event_spelling/records.json'
import index from '../../../examples/event_index/records.json'
import growth from '../../../examples/event_growth/records.json'
import type { Beat } from '../../components/Lab'

type Said = [text: string, tone?: 'good' | 'bad']
export const num = (n: number) => n.toLocaleString('ja-JP')
/** 1ミリ秒以上は整数、それより短い時間は小数第1位まで表示する。 */
export const msText = (ms: number) => (ms < 10 ? ms.toFixed(1) : num(Math.round(ms))) + 'ミリ秒'
export const secText = (ms: number) => (ms / 1000).toFixed(1) + '秒'

/* 5万件から20件を表示する検索 */
export const pageWays = [
  { value: 'name', label: 'イベント名を LIKE' },
  { value: 'both', label: '説明文も LIKE' },
  { value: 'words', label: '全文検索' },
] as const
export const pageWords = [
  { value: '土星', label: '土星' },
  { value: '会場', label: '会場' },
  { value: '天文', label: '天文' },
] as const
export type PageWay = (typeof pageWays)[number]['value']
export type PageWord = (typeof pageWords)[number]['value']
interface Page {
  sql: string
  found: number
  seventh: boolean
  rows: number
  by: string
  key: string
  ms: number
}
interface Small {
  size: number
  tokens: Record<string, string[]>
  found: Record<Input, Record<Shape, string[]>>
}
export const wordData = words as unknown as {
  total: number
  upcoming: number
  pages: Record<PageWay, Record<PageWord, Page>>
  patterns: Record<string, { type: string; key: string | null; rows: number; found: number }>
  build: { ms: number; read: number; lock: number; write: number; refused: string }
  mismatch: string
  like_one: Page
  title_first: { found: number; titled: number; shown: number; sql: string; rows: number; ms: number }
  either: { type: string; rows: number; found: number }
  uncommitted: { match: number; like: number }
  committed: { match: number; like: number }
  schema: string[]
  structure: string[]
  copies: { schema: number; structure: number }
  inserts: Record<'with' | 'without', { one: number; all: number }>
  titles: string[]
  stopwords: string[]
  stopword: Record<'default' | 'all', { now: string; found: string[] }> & { same_definition: boolean }
  matching: Record<string, string[]>
  matching_sql: string
  resized: Record<'before' | 'restarted' | 'rebuilt', { size: number; one: number; two: number }>
  small: Record<Kind, Small>
  single: { pages: Record<string, Page> }
}
export const pageOf = (way: PageWay, word: PageWord) => wordData.pages[way][word]
/** 引用符の前の \ は、Active Recordが値を文字列にするときに付けたもの。取り除いても同じ文字列になる。 */
export const pageSql = (way: PageWay, word: PageWord) =>
  pageOf(way, word)
    .sql.replaceAll('\\"', '"')
    .replace(/^SELECT events\.\*/, 'SELECT *')
    .replace(/ (?=WHERE |OR |ORDER BY )/g, '\n')
    .replace(/events\.(?=starts_at|id)/g, '')
export const pageBars = (word: PageWord) =>
  pageWays.map(({ value, label }) => {
    const { rows, ms } = pageOf(value, word)
    return { label, parts: [{ name: '読んだ行', value: rows, tone: 0 as const }], note: msText(ms) }
  })
export function describePage(way: PageWay, word: PageWord): Said {
  const { found, rows, seventh } = pageOf(way, word)
  if (!found)
    return rows
      ? [`${way === 'name' ? 'イベント名に' : ''}「${word}」を含むイベントは見つかりません。それを調べるために、${num(rows)}行をすべて読みました。`, 'bad']
      : [`「${word}」を含むイベントがないことは、イベントを1行も読まずに分かりました。`, 'good']
  const list = `「${word}」を含むイベントは${num(found)}件です。最初の20件を表示するために、${num(rows)}行を読みました。`
  return [list + (seventh && word === '土星' ? '夜の天体観測会も見つかっています。' : ''), rows > found ? undefined : rows > 10_000 ? 'bad' : 'good']
}

/* 10件のイベント名で、検索語の渡し方を変える */
export const kinds = [
  { value: 'default', label: 'デフォルト' },
  { value: 'all', label: 'ストップワードなし' },
  { value: 'single', label: '1文字ずつ' },
] as const
export const shapes = [
  { value: 'natural', label: '自然言語モード' },
  { value: 'plain', label: 'ブールモード' },
  { value: 'quoted', label: '" で囲む' },
  { value: 'star', label: '* を付ける' },
] as const
export const inputs = ['天体観測会', '星', 'AI', 'Rails', '(天体', 'C++', '京都'].map((value) => ({ value, label: value }))
export type Kind = (typeof kinds)[number]['value']
export type Shape = (typeof shapes)[number]['value']
export type Input = string
/** 参加者が見つけたいイベント。京都で開くイベントはない。 */
const wantedTitles: Record<Input, string[]> = {
  天体観測会: ['夜の天体観測会'],
  星: ['流星群の観測会', '星空観察会', '夏の流れ星'],
  AI: ['AI入門'],
  Rails: ['Rails勉強会'],
  '(天体': ['夜の天体観測会'],
  'C++': ['C++勉強会'],
  京都: [],
}
export interface Token {
  text: string
  kept: boolean
}
/** ngram と同じ方法で文字列を分ける。記号は分けた語に入らない。 */
export function tokensOf(text: string, kind: Kind): Token[] {
  const { size } = wordData.small[kind]
  const runs = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
  return runs
    .flatMap((run) => Array.from({ length: Math.max(0, run.length - size + 1) }, (_, i) => run.slice(i, i + size)))
    .map((part) => ({ text: part, kept: kind !== 'default' || !wordData.stopwords.some((w) => part.includes(w)) }))
}
export const against = (input: Input, shape: Shape) =>
  ({
    natural: `AGAINST('${input}')`,
    plain: `AGAINST('${input}' IN BOOLEAN MODE)`,
    quoted: `AGAINST('"${input}"' IN BOOLEAN MODE)`,
    star: `AGAINST('${input}*' IN BOOLEAN MODE)`,
  })[shape]
interface TitleRow {
  title: string
  tokens: { text: string; used: boolean }[]
  mark: '見つかった' | '見つからない' | '別の語なのに見つかった' | ''
}
export function titleRows(input: Input, shape: Shape, kind: Kind): TitleRow[] {
  const { found, tokens } = wordData.small[kind]
  const used = tokensOf(input, kind).filter((t) => t.kept).map((t) => t.text)
  const star = shape === 'star' && [...input].length < wordData.small[kind].size
  return wordData.titles.filter((title) => title !== '写真教室').map((title) => {
    const hit = found[input][shape].includes(title)
    const wanted = wantedTitles[input].includes(title)
    return {
      title,
      tokens: tokens[title].map((text) => ({ text, used: star ? text.startsWith(input) : used.includes(text) })),
      mark: hit ? (wanted ? '見つかった' : '別の語なのに見つかった') : wanted ? '見つからない' : '',
    }
  })
}
export function describeTitles(input: Input, shape: Shape, kind: Kind): Said {
  const rows = titleRows(input, shape, kind)
  const names = (mark: TitleRow['mark']) => rows.filter((r) => r.mark === mark).map((r) => r.title)
  const [hits, missed, extra] = [names('見つかった'), names('見つからない'), names('別の語なのに見つかった')]
  const quote = (titles: string[]) => titles.map((t) => `「${t}」`).join('、')
  const text = [
    missed.length && `${quote(missed)}が見つかりません。`,
    extra.length && `${quote(extra)}${hits.length ? 'も' : 'が'}見つかりました。`,
    !missed.length && !extra.length && (hits.length ? `${quote(hits)}だけが見つかりました。` : '1件も見つかりませんでした。'),
  ]
    .filter(Boolean)
    .join('')
  return [text, missed.length || extra.length ? 'bad' : 'good']
}

/* 表記ゆれ */
export const rules = [
  { value: 'utf8mb4_0900_ai_ci', label: 'utf8mb4_0900_ai_ci' },
  { value: 'utf8mb4_ja_0900_as_cs', label: 'utf8mb4_ja_0900_as_cs' },
  { value: 'utf8mb4_bin', label: 'utf8mb4_bin' },
  { value: 'normalized', label: '表記をそろえたカラム' },
] as const
export const comparisons = [
  { value: 'like', label: 'LIKE' },
  { value: 'match', label: '全文検索' },
  { value: 'equal', label: '=' },
] as const
export type Rule = (typeof rules)[number]['value']
export type Comparison = (typeof comparisons)[number]['value']
export const spellingData = spelling as unknown as {
  default: string
  pairs: [input: string, word: string, title: string, same: boolean][]
  results: Record<Rule, Record<Comparison, boolean[]>>
  normalized: Record<string, string>
  changed: Record<string, string>
  found: Record<string, string[]>
  missing: number[]
  sql: string
  saved: string
  bypassed: Record<string, string[]>
}
export function spellingRows(rule: Rule, comparison: Comparison) {
  const shown = (text: string) => (rule === 'normalized' ? spellingData.normalized[text] : text)
  return spellingData.pairs.map(([input, word, title, same], i) => {
    const hit = spellingData.results[rule][comparison][i]
    return { input: shown(input), kept: shown(comparison === 'equal' ? word : title), same, hit, fit: hit === same }
  })
}
export function describeSpelling(rule: Rule, comparison: Comparison): Said {
  const rows = spellingRows(rule, comparison)
  const [same, other] = [rows.filter((r) => r.same), rows.filter((r) => !r.same)]
  const missed = same.filter((r) => !r.hit).length
  const mixed = other.filter((r) => r.hit).length
  if (!missed && !mixed) return [`同じ語として見つけたい${same.length}組がすべて見つかり、別の語の${other.length}組は見つかりません。`, 'good']
  return [
    [
      !missed
        ? `見つけたい${same.length}組はすべて見つかりました。`
        : missed === same.length
          ? `見つけたい${same.length}組が1組も見つかりません。`
          : `見つけたい${same.length}組のうち${missed}組が見つかりません。`,
      mixed === other.length
        ? `別の語の${other.length}組も見つかりました。`
        : mixed
          ? `別の語の${other.length}組のうち${mixed}組も見つかりました。`
          : `別の語の${other.length}組は見つかりません。`,
    ].join(''),
    'bad',
  ]
}

/* 検索エンジンとの同期 */
export const scenes = [
  { value: 'stopped', label: '停止中に変更' },
  { value: 'order', label: '2回続けて変更' },
  { value: 'rebuild', label: '作り直し中に変更' },
] as const
export type Scene = (typeof scenes)[number]['value']
export const guards: Record<Scene, { value: 'off' | 'on'; label: string }[]> = {
  stopped: [
    { value: 'off', label: '保存した直後に送信' },
    { value: 'on', label: 'ジョブで送信' },
  ],
  order: [
    { value: 'off', label: 'バージョンを付けない' },
    { value: 'on', label: 'lock_version を付ける' },
  ],
  rebuild: [
    { value: 'off', label: '切り替えて終わる' },
    { value: 'on', label: '切り替えた後に再送' },
  ],
}
export type Guard = 'off' | 'on'
export const indexData = index as unknown as {
  tokens: { cjk: Record<string, string[]> }
  kuromoji: string
  plugins: string[]
  load: { ms: number; count: number }
  pages: Record<string, { found: number; ms: number }>
  ranking: { score: Record<string, number>; first: string }
  memory: string
  fresh: { before: number; after: number }
  destroyed: { before: boolean; after: boolean }
  stopped: {
    direct: { error: string; mysql: string; search: string }
    job: { first: string; between: string; second: string; mysql: string; search: string }
  }
  order: Record<'plain' | 'version', { versions: [number, number]; middle: string; refused?: string; mysql: string; search: string }>
  rebuild: Record<'plain' | 'resend', { during: { v1: string; v2: string }; alias: string[]; mysql: string; search: string }>
  compared: Record<'missing' | 'extra' | 'old', number[]>
}
export const syncLanes: Record<Scene, string[]> = {
  stopped: ['Rails', 'MySQL', 'OpenSearch'],
  order: ['先のジョブ', '後のジョブ', 'OpenSearch'],
  rebuild: ['作り直す処理', 'ジョブ', 'OpenSearch'],
}
const [before, first, last] = ['夜の天体観測会', '夜の天体観測会（満席）', '夜の天体観測会（追加募集）']
export function syncBeats(scene: Scene, guard: Guard): Beat[] {
  const { stopped, order } = indexData
  const on = guard === 'on'
  if (scene === 'stopped')
    return [
      { lane: 0, text: `主催者が名前を「${last}」に変更` },
      { lane: 1, text: '変更をコミット', code: 'UPDATE events …' },
      ...(on
        ? ([
            { lane: 0, text: 'ジョブを登録し、主催者に完了画面を返す', code: 'IndexEventJob' },
            { lane: 2, text: '停止しているので、ジョブが失敗', state: 'refused' },
            { lane: 0, text: 'ジョブが、次のリトライの時刻を決める', code: 'retry_on Faraday::Error', state: 'waiting' },
            { lane: 2, text: '起動した後のリトライで、新しい名前を保存' },
          ] satisfies Beat[])
        : ([
            { lane: 2, text: '停止しているので、送信が失敗', code: stopped.direct.error, state: 'refused' },
            { lane: 0, text: '主催者にはエラーの画面が表示される', state: 'refused' },
            { lane: 2, text: '起動した後も、前の名前のまま', state: 'quiet' },
          ] satisfies Beat[])),
    ]
  if (scene === 'order')
    return [
      { lane: 0, text: `「${first}」を読む`, code: `lock_version ${order.version.versions[0]}` },
      { lane: 1, text: `次の変更の後に、「${last}」を読む`, code: `lock_version ${order.version.versions[1]}` },
      { lane: 1, text: '先に送信' },
      { lane: 2, text: `「${order[on ? 'version' : 'plain'].middle}」を保存` },
      { lane: 0, text: '遅れて送信' },
      on
        ? { lane: 2, text: '保存済みのバージョンより古いので拒否', code: '409 Conflict', state: 'refused' }
        : { lane: 2, text: '後から届いた古い名前で上書き', state: 'refused' },
    ]
  return [
    { lane: 0, text: 'events_v2 を作り、作り始めた時刻を保存' },
    { lane: 0, text: 'すべてのイベントを events_v2 に登録' },
    { lane: 1, text: `名前を「${last}」に変えたイベントを送信` },
    { lane: 2, text: 'エイリアスが指す events_v1 に保存', code: 'events → events_v1' },
    { lane: 0, text: 'エイリアスの指す先を変更', code: 'events → events_v2' },
    on
      ? { lane: 0, text: '作り始めた時刻より後に更新したイベントを再送' }
      : { lane: 2, text: 'events_v2 には前の名前が残っている', state: 'refused' },
    ...(on ? ([{ lane: 2, text: 'events_v2 に新しい名前を保存' }] satisfies Beat[]) : []),
  ]
}
export function syncEnd(scene: Scene, guard: Guard) {
  const on = guard === 'on'
  const { stopped, order, rebuild } = indexData
  return { stopped: on ? stopped.job : stopped.direct, order: order[on ? 'version' : 'plain'], rebuild: rebuild[on ? 'resend' : 'plain'] }[scene]
}
export function describeSync(scene: Scene, guard: Guard): Said {
  const { mysql, search } = syncEnd(scene, guard)
  return mysql === search
    ? ['OpenSearchにも、MySQLと同じ名前が保存されています。「追加募集」で検索すると見つかります。', 'good']
    : [`OpenSearchには「${search}」が残っています。「追加募集」で検索しても見つかりません。`, 'bad']
}
export const oldName = before

/* 件数と範囲を変えた検索の時間 */
export const sizes = [
  { value: '5000', label: '5千件' },
  { value: '50000', label: '5万件' },
  { value: '500000', label: '50万件' },
] as const
export const ranges = [
  { value: 'all', label: 'すべてのイベント' },
  { value: 'upcoming', label: 'これから開くイベント' },
] as const
export type Size = (typeof sizes)[number]['value']
export type Range = (typeof ranges)[number]['value']
export type Way = 'like' | 'words'
export const wayNames: Record<Way, string> = { like: 'LIKE', words: '全文検索' }
interface Cost {
  found: number
  count: number
  rows: number
  ms: number
}
export const growthData = growth as unknown as {
  sizes: Record<Size, { upcoming: number; build: number; ways: Record<Way, Record<Range, Record<PageWord, Cost>>> }>
}
export const costOf = (size: Size, range: Range, word: PageWord, way: Way) => growthData.sizes[size].ways[way][range][word]
const total = (c: Cost) => c.ms + c.count
export const costBars = (size: Size, range: Range, word: PageWord) =>
  (['like', 'words'] as const).map((way) => {
    const cost = costOf(size, range, word, way)
    return {
      label: wayNames[way],
      parts: [
        { name: '最初の20件', value: cost.ms, tone: 0 as const },
        { name: '件数', value: cost.count, tone: 2 as const },
      ],
      note: `20件のために読んだ行は${num(cost.rows)}行`,
    }
  })
export function describeCost(size: Size, range: Range, word: PageWord): Said {
  const [like, full] = (['like', 'words'] as const).map((way) => costOf(size, range, word, way))
  const [a, b] = [total(like), total(full)]
  const faster = a < b ? 'LIKE' : '全文検索'
  const found = like.found ? `「${word}」を含むイベントは${num(like.found)}件です。` : `「${word}」を含むイベントはありません。`
  return [`${found}合計の時間は LIKE が${msText(a)}、全文検索が${msText(b)}で、${faster}のほうが短くなりました。`]
}
