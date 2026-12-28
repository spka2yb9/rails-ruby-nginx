import { capacity } from './capacity'
import { investigation } from './investigation'
import { members } from './members'
import { servers } from './servers'
import { first, next, last, terms } from './foundations'
import type { ChapterInfo, LessonInfo, Term } from './lesson'
import { windows } from './windows'
import { notices } from './notices'
import { waiting } from './waiting'
import { rollout } from './rollout'
import { measure } from './measure'
import { incident } from './incident'
import { lead } from './lead'

/** 章のフォルダに info.ts を置いた章。 */
export const added = Object.values(
  import.meta.glob<{ chapter: ChapterInfo }>('./chapters/**/*.info.ts', { eager: true }),
).map((m) => m.chapter)

const written: LessonInfo[] = [
  ...first,
  ...next,
  {
    id: '9',
    nav: '予約の保存',
    part: '最初の予約を受け付ける',
    title: '予約を1件保存する',
    intro: '名前を入力して予約し、画面に表示された予約番号と、データベースに保存されたレコードを見比べましょう。',
    sections: ['保存の仕組み', 'Rubyを実行', 'SQLを実行', '実行記録とRSpec'],
    terms: [
      'フォーム POST params expect event_id 外部キー controller モデル save 303 422 GET リダイレクト 再読み込み',
      '名前 検証 空欄 バリデーション presence',
      'SQLite SELECT INSERT UPDATE テーブル 名簿',
      'Rails 失敗 テスト request spec MySQL 内部 ソースコード save TracePoint super_method source_location',
    ],
    sources: [
      ['Active Recordのバリデーション', 'https://guides.rubyonrails.org/active_record_validations.html'],
      ['redirect_toとステータスコード', 'https://api.rubyonrails.org/classes/ActionController/Redirecting.html'],
      ['SQLの実行を記録する', 'https://guides.rubyonrails.org/active_support_instrumentation.html'],
      [
        'Rails 8.1.2のActiveRecord::Validations',
        'https://api.rubyonrails.org/v8.1.2/classes/ActiveRecord/Validations.html',
      ],
      ['Rubyでメソッドの定義をたどる', 'https://docs.ruby-lang.org/en/3.4/UnboundMethod.html'],
      ['TracePointで呼び出しと戻り値を記録する', 'https://docs.ruby-lang.org/en/3.4/TracePoint.html'],
      ['ブラウザで動くSQLite（WebAssembly）', 'https://sqlite.org/wasm/doc/trunk/index.md'],
    ],
  },
  ...last,
  ...members,
  ...servers,
  ...investigation,
  ...capacity,
  ...windows,
  ...notices,
  ...waiting,
  ...rollout,
  ...measure,
  ...incident,
  ...lead,
]

/** 演習の番号は e6 のように書き、部の最後の章の次に置く。 */
export const practice = (l: LessonInfo) => l.id.startsWith('e')
export const pathsOf = (l: LessonInfo) => l.sections.map((_, j) => l.id + '/' + j)
export const chapterName = (l: LessonInfo) => (practice(l) ? `第${l.id.slice(1)}部の演習` : `第${l.id}章`)

const numbered = [...written, ...added.filter((l) => !practice(l))].sort((a, b) => Number(a.id) - Number(b.id))
/** 演習を含む、開く順番の一覧。 */
export const lessons: LessonInfo[] = numbered.flatMap((l, i) =>
  l.part === numbered[i + 1]?.part ? [l] : [l, ...added.filter((e) => practice(e) && e.part === l.part)],
)

export const glossary: Term[] = [...terms, ...added.flatMap((c) => c.glossary ?? [])]

/** 同じ部の名前が続く章を、1つの部にまとめる。 */
export const parts = lessons.reduce<{ label: string; title: string; items: LessonInfo[] }[]>((all, l) => {
  if (all.at(-1)?.title !== l.part) all.push({ label: `第${all.length + 1}部`, title: l.part, items: [] })
  all.at(-1)!.items.push(l)
  return all
}, [])

// この章の説明で使う考え方を初めて扱った節。
const reviewed: Record<string, string[]> = {
  2: ['1/1'],
  3: ['2/1'],
  4: ['3/0'],
  5: ['1/1', '4/0'],
  6: ['4/0'],
  7: ['3/1', '4/0', '6/0'],
  8: ['3/0', '4/0', '7/0'],
  9: ['6/0', '7/0', '8/1'],
  10: ['5/0', '9/0'],
  11: ['7/0', '9/0', '10/0'],
  13: ['3/0', '8/0', '10/0'],
  14: ['5/1', '11/0', '13/1'],
  15: ['1/1', '10/0', '14/1'],
  16: ['9/0', '14/1', '15/1'],
  17: ['8/0', '13/1', '14/1', '16/1'],
  18: ['5/1', '10/1', '14/2', '16/2', '17/3'],
  20: ['2/0', '14/1', '17/0', '18/2'],
  21: ['2/0', '4/0', '6/0', '20/1'],
  22: ['3/0', '7/0', '20/3', '21/3'],
  23: ['20/1', '21/1', '22/0', '22/2'],
  24: ['3/0', '22/1', '22/2', '23/3'],
  25: ['18/2', '20/0', '21/2', '23/2', '24/2'],
  26: ['5/0', '9/0', '18/1', '25/3'],
  27: ['5/1', '11/0', '14/1', '16/2', '26/1'],
  28: ['4/0', '7/0', '27/1', '27/2'],
  29: ['11/0', '16/2', '28/0', '28/1', '28/2', '28/3'],
  30: ['21/0', '21/3', '25/2', '28/2', '29/0', '29/3'],
  31: ['3/0', '13/1', '14/1', '22/0', '24/3', '27/1', '28/1', '30/2'],
  32: ['7/0', '11/0', '27/3', '28/3', '29/2', '29/4', '31/2'],
  37: ['6/0', '9/2', '11/0', '16/0', '16/1', '32/1'],
  38: ['6/1', '9/0', '13/0', '16/2', '27/1', '37/1'],
  39: ['9/0', '16/1', '31/3', '37/2'],
  40: ['16/1', '22/0', '37/4', '38/2', '39/1'],
  41: ['16/1', '22/0', '38/2', '39/0', '40/1'],
}
export const reviewSections: Record<string, string[]> = {
  ...reviewed,
  ...Object.fromEntries(lessons.flatMap((l) => (l.review ? [[l.id, l.review]] : []))),
}

export function readRoute(hash = location.hash) {
  const [, chapter, section] = hash.split('/')
  const lesson = lessons.find((l) => l.id === chapter)
  if (!lesson) return { lesson: lessons[0], tab: 0 }
  const tab = /^\d+$/.test(section) && lesson.sections[Number(section)] ? Number(section) : 0
  return { lesson, tab }
}
