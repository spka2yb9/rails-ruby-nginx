import data from '../../../examples/large_change/records.json'
import type { Example, Stat } from '../windows/trial'
import { dateName } from './calendar'
import { workdays } from './plan'
import { totals } from './review'

export const changeData = data
const { arrived } = data

/* 大きな差分の確認 */
export type Look = 'files' | 'table' | 'url' | 'access' | 'tests'
const contents: [name: string, files: RegExp][] = [
  ['回答を保存するテーブル', /migrate|models\/(survey_answer|reservation)/],
  ['参加者が回答する画面', /survey_answers(_|\/)/],
  ['アンケートのメールの送信', /survey_mailer|send_surveys/],
  ['主催者が回答を見る画面', /models\/event|host\/surveys\/show/],
  ['メールの共通レイアウト', /layouts/],
  ['2つ以上の変更が入ったファイル', /./],
]
/** 画面のファイルは名前が同じものがあるので、ディレクトリも残す。マイグレーションの日時は省く。 */
const shortName = (file: string) => (file.startsWith('app/views/') ? file.slice(10) : file.replace(/.*\/(\d+_)?/, ''))
/** 20個のファイルを、変更の内容ごとに分ける。 */
export const groups = contents.map(([name], i) => {
  const files = arrived.files.filter((f) => contents.findIndex(([, p]) => p.test(f.file)) === i)
  return { name, names: files.map((f) => shortName(f.file)), ...totals(files) }
})

const all = totals(arrived.files)
const own = arrived.tests.map((name) => ({ name, passed: true }))
export const looks: Record<Look, { name: string; tests: { title: string; examples: Partial<Example>[] }[]; result: string }> = {
  files: {
    name: '変更の内容',
    tests: [],
    result: `${all.files}個のファイルで、${all.added}行を追加しています。変更は5種類あります。`,
  },
  table: {
    name: 'テーブル',
    tests: [{ title: 'レビューで足したテスト', examples: [arrived.checks[0]] }],
    result: '同じメールから2回回答すると、2件とも保存されました。',
  },
  url: {
    name: '公開するURL',
    tests: [{ title: 'レビューで足したテスト', examples: [arrived.checks[1]] }],
    result: 'URLの番号を1つ増やすと、森さんの名前が表示されました。',
  },
  access: {
    name: '回答を見られる人',
    tests: [{ title: 'レビューで足したテスト', examples: [arrived.checks[2]] }],
    result: `ほかの主催者も、回答を開けました。回答が20件のとき、この画面が発行したSQLは${arrived.queries.length}本です。`,
  },
  tests: {
    name: 'テスト',
    tests: [
      { title: '作者が書いたテスト', examples: own },
      { title: 'レビューで足したテスト', examples: arrived.checks },
    ],
    result: `作者が書いた${own.length}件はすべて成功し、レビューで足した${arrived.checks.length}件はすべて失敗しました。`,
  },
}

/* プルリクエストの分割 */
const [pick] = data.shown.pick
/** git restore -p の質問と答え、変わった行。変わっていない行は省く。 */
export const picked = [`$ ${pick.cmd}`, ...pick.out.slice(pick.out.findIndex((l) => l.startsWith('(1/1)'))).filter((l) => /^[(S+]/.test(l))].join('\n')
export type Way = 'one' | 'layers' | 'units'
export type Turn = 'smooth' | 'layout' | 'revert'
export const wayNames: Record<Way, string> = { one: '1つのまま', layers: 'ファイルの種類ごと', units: '使える単位ごと' }
export const turnNames: Record<Turn, string> = {
  smooth: 'レビューが1往復で終わる',
  layout: 'デザインの確認を待つ',
  revert: '主催者が回答を見る画面を取り消す',
}
interface Part {
  title: string
  files: Stat[]
  tests: number
  /** 17日の送信に必要な変更が入っている */
  needed: boolean
  /** next は前の変更と並行してレビューし、前の後にマージする。later は前をマージしてからレビューを頼む。 */
  order: 'alone' | 'next' | 'later'
}
const parts: Record<Way, Part[]> = {
  one: [{ title: '開催後のアンケートを追加する', files: arrived.files, tests: arrived.tests.length, needed: true, order: 'alone' }],
  layers: data.layers.map((l) => ({ ...l, needed: l.id !== 'tests', order: 'next' })),
  units: data.units.map((u) => ({
    ...u,
    needed: ['table', 'answer', 'mail'].includes(u.id),
    order: u.id === 'layout' ? 'alone' : u.id === 'summary' ? 'later' : 'next',
  })),
}
const has = (p: Part, file: string) => p.files.some((f) => f.file.endsWith(file))
const reverted = { one: arrived.revert, layers: data.layers[1].revert!, units: data.merged.revert }

/** 12日に直してレビューを頼み、1往復に1営業日かかると仮定する。デザインの担当者は19日に戻る。 */
export const opened = '2027-08-12'
export const classDay = '2027-08-17'
const designerBack = '2027-08-19'
/** マージした変更は、次の営業日の10時にデプロイする。 */
const nextDay = (date: string) => workdays[workdays.indexOf(date) + 1]
const last = (...dates: string[]) => dates.sort().at(-1)!
export function splitChange(way: Way, turn: Turn) {
  let before = opened
  const rows = parts[way].map((p) => {
    const reviewed = nextDay(p.order === 'later' ? before : opened)
    const waits = turn === 'layout' && has(p, 'layouts/mailer.html.erb')
    const merged = last(reviewed, waits ? designerBack : '', p.order === 'alone' ? '' : before)
    if (p.order !== 'alone') before = merged
    return { ...p, ...totals(p.files), merged, waits, back: turn === 'revert' && has(p, 'host/surveys/show.html.erb') }
  })
  const ready = nextDay(last(...rows.filter((r) => r.needed).map((r) => r.merged)))
  const { files, status } = reverted[way]
  return {
    rows,
    ready,
    good: ready <= classDay && (turn !== 'revert' || status === 200),
    result:
      turn === 'revert'
        ? `取り消すと、${files}個のファイルが元に戻りました。送ったメールのURLを開くと${status}が返ります。`
        : `アンケートのボタンは、${dateName(ready)}の10時から使えます。${ready > classDay ? '17日の教室には間に合いません。' : ''}`,
  }
}
