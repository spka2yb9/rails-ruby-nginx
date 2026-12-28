import { lessons } from './book'
import { requests, type Entry } from './skills'

type Texts = Record<string, string[]>

/** 節ごとに、検索する文字をまとめる。codes は、本文のコードの枠にある文字。章の紹介文は、関係のない節が並ばないように最初の節だけに入れる。 */
export const collect = (bodies: Texts, codes: Texts) =>
  lessons.flatMap((lesson) =>
    lesson.sections.map((name, j) => {
      const body = bodies[lesson.id]?.[j] ?? ''
      const code = codes[lesson.id]?.[j] ?? ''
      const prose = [lesson.title, j ? '' : lesson.intro, name, lesson.terms[j], body].join(' ').toLowerCase()
      return { lesson, name, j, body, code, prose, all: prose + ' ' + code.toLowerCase() }
    }),
  )
export type Section = ReturnType<typeof collect>[number]

/** 空白で区切る。貼り付けたエラーメッセージにある「:」などを、語の終わりから除く。 */
export const split = (text: string) =>
  text.toLowerCase().split(/\s+/).map((word) => word.replace(/(?<=\w)[:;,.]+$/, '')).filter(Boolean)
export const has = (value: string, words: string[]) => words.every((w) => value.toLowerCase().includes(w))

const entries = requests.flatMap((r) => r.items)
const wording = ({ title, terms }: Entry) => title + ' ' + terms

const segmenter = new Intl.Segmenter('ja', { granularity: 'word' })
/** 文やエラーメッセージを単語に分ける。1文字の語と、「する」「たい」のようなひらがなだけの語は使わない。 */
const pieces = (text: string) => [
  ...new Set(
    [...segmenter.segment(text.toLowerCase())]
      .filter((s) => s.isWordLike && s.segment.length > 1 && !/^[ぁ-んー]+$/.test(s.segment))
      .map((s) => s.segment),
  ),
]
/** 単語があるかを調べる。英数字は単語の先頭から比べ、3文字までなら終わりも比べる（to で token に一致させない）。 */
const holds = (word: string) => {
  if (/[^\x20-\x7e]/.test(word)) return (text: string) => text.includes(word)
  const pattern = new RegExp('(?<![a-z0-9])' + word.replace(/\W/g, '\\$&') + (word.length > 3 ? '' : '(?![a-z0-9])'))
  return (text: string) => pattern.test(text)
}

/** 珍しい語を多く含む順に並べる。head にある語は2倍に数え、4つに1つ以上が含む語は数えない。入力した語と一致した分が少ないものは返さない。 */
function nearest<T>(items: T[], words: string[], limit: number, all: (item: T) => string, head: (item: T) => string) {
  const texts = items.map((item) => [all(item).toLowerCase(), head(item).toLowerCase()])
  const rare = words
    .map((word) => ({ word, counts: texts.map((t) => t.filter(holds(word)).length) }))
    .map((w) => ({ ...w, weight: Math.log(items.length / Math.max(1, w.counts.filter(Boolean).length)) ** 2 }))
    .filter(({ weight }) => weight > Math.log(4) ** 2)
    .sort((a, b) => b.weight - a.weight)
  const enough = rare.reduce((sum, { weight }) => sum + weight, 0) * 0.2
  const scored = items
    .map((item, i) => ({ item, score: rare.reduce((sum, { counts, weight }) => sum + weight * counts[i], 0) }))
    .sort((a, b) => b.score - a.score)
  return {
    items: scored.filter(({ score }) => score > enough && score >= scored[0].score * 0.4).slice(0, limit).map(({ item }) => item),
    words: rare.filter(({ counts }) => counts.some(Boolean)).map(({ word }) => word),
  }
}

/** すべての語を含むものを探す。症状や依頼にも節にもなければ、近いものを返す。 */
export function find(text: string, sections: Section[]) {
  const words = split(text)
  const asked = entries.filter((entry) => has(wording(entry), words))
  if (!words.length) return { asked, hits: [], words, near: false }
  // 節の名前や題に一致した節を先に、コードだけに一致した節を最後に出す。
  const hits = sections
    .filter(({ all }) => has(all, words))
    .map((s) => ({ s, rank: [s.name, s.lesson.title, s.lesson.terms[s.j], s.prose, ''].findIndex((v) => !v || has(v, words)) }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ s }) => s)
  if (asked.length || hits.length || !sections.length) return { asked, hits, words, near: false }
  const nearHits = nearest(sections, pieces(text), 8, (s) => s.all, (s) => s.lesson.title + ' ' + s.name + ' ' + s.lesson.terms[s.j])
  const nearAsked = nearest(entries, pieces(text), 3, wording, (entry) => entry.title)
  // 印は語の一部にも付くので、「Too」の「To」に付かないように3文字以下の英数字を除く。
  const marks = [...nearHits.words, ...nearAsked.words].filter((w) => !/^[a-z0-9]{1,3}$/.test(w))
  return { asked: nearAsked.items, hits: nearHits.items, words: marks, near: true }
}

/** 語の前後を抜き書きする。本文になければコードの枠から、どちらにもなければ章の題を返す。 */
export function excerpt({ body, code, lesson }: Section, words: string[]) {
  for (const word of words)
    for (const source of [body, code]) {
      const at = source.toLowerCase().indexOf(word)
      if (at < 0) continue
      // 文の初めが近ければそこから、遠ければ手前の単語の初めから書く。
      const sentence = source.lastIndexOf('。', at) + 1
      const near = at - sentence <= 36
      const from = near ? sentence : segmenter.segment(source).containing(at - 18)!.index
      return (near ? '' : '…') + source.slice(from, from + 68).trim() + '…'
    }
  return lesson.title
}
