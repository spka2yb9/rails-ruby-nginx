import data from '../../../examples/takeover/records.json'
import type { Command } from '../../components/Lab'
import { dateName, daysTo } from './calendar'
import { workdays } from './plan'

export const takeoverData = data

/* 3日目から9日目に実行したコマンド。出力は記録、説明は出力のどこを読むか */
export type Day = keyof typeof data.days
const local = '~/courses$'
const server = 'server:/var/www/courses$'
export const surveys: Record<Day, { title: string; prompt: string; notes: string[] }> = {
  '3': {
    title: '7月21日　証明書と作った会社の連絡先',
    prompt: local,
    notes: [
      'notAfter は証明書の期限です。GMTはUTCと同じ時刻なので、日本時間では8月20日9時に切れます。',
      '作った会社のメールアドレスが3つのファイルに残っていました。-n を付けたので、行番号も表示しています。',
    ],
  },
  '4': {
    title: '7月22日　RubyとRailsのバージョン',
    prompt: local,
    notes: [
      'アプリが使うRubyのバージョンです。',
      'Gemfile.lock からRailsの行だけを表示しました。',
      'Solution の行には脆弱性ごとに、修正されたバージョンが表示されます。18件とも、修正版があるのは8.0と8.1だけです。',
    ],
  },
  '5': {
    title: '7月23日　テーブルの制約',
    prompt: server,
    notes: [
      'ユニークインデックスは会員のメールアドレスにしかありません。',
      '会員と講座コードが同じ行が、2件以上ある組を数えました。同じ人が同じ講座に2回申し込んだ組が41あります。',
    ],
  },
  '6': {
    title: '7月26日　変更の多いファイル',
    prompt: local,
    notes: [
      'この1年に変更した回数が多い順に、5つのファイルを表示しました。',
      '選考のコードのコミットメッセージを、新しい順に4件表示しました。どれも選考の結果に関わる修正です。',
      'git ls-files は、Gitが管理しているファイルの名前を表示します。テストがあるのは3つのモデルだけで、選考のテストはありません。',
    ],
  },
  '7': {
    title: '7月27日　定期実行',
    prompt: server,
    notes: [
      '時刻の次に書いてあるのが、実行するユーザーです。2行目は vendor01 というユーザーのスクリプトを毎朝6時に実行しています。',
      '何も表示されません。毎朝6時の処理はリポジトリに入っていません。',
    ],
  },
  '8': {
    title: '7月28日　復元したDBとファイル',
    prompt: local,
    notes: [
      '会員、申し込み、書類の件数です。本番のDBと同じでした。',
      '書類1,862件のうち、ファイルが残っているものを数えました。1つもありません。',
    ],
  },
  '9': {
    title: '7月29日　テストとデプロイの手順',
    prompt: local,
    notes: [
      '14件のうち2件が失敗しました。どちらも受付期間のテストです。',
      '何も表示されません。GitHub Actionsの設定がないので、テストは自動では実行されていません。',
      'デプロイの手順です。問題が起きたときに、前のバージョンへ戻す手順は書いてありません。',
    ],
  },
}
export const dayOptions = (Object.keys(surveys) as Day[]).map((value) => ({ value, label: `${value}日目` }))
export const commandsOf = (day: Day): Command[] => data.days[day].map((c, i) => ({ ...c, note: surveys[day].notes[i] }))

/* 見つかった危険。日数は仮の値で、1人で1つずつ対応する。by は、この日までに終われば間に合う日 */
export const dangers = [
  { id: 'cert', name: '証明書', days: 1, by: '2027-08-19', late: '8月20日9時から申し込めない' },
  { id: 'rails', name: 'Rails 7.2', days: 30 },
  { id: 'mysql', name: 'MySQL 8.0', days: 10 },
  { id: 'twice', name: '二重の申し込み', days: 2, by: '2027-08-13', late: '16日からの受付で、また二重に申し込まれる' },
  { id: 'selection', name: '選考のコード', days: 3, by: '2027-08-31', late: 'テストのないまま、9月1日の選考の条件を変える' },
  { id: 'roster', name: '名簿の送信', days: 1, by: '2027-08-06', late: '7日の講座から、講師に名簿が届かない' },
  { id: 'files', name: '書類のファイル', days: 1 },
] as const
export type Danger = (typeof dangers)[number]['id']
export const orders = {
  found: [],
  old: ['mysql', 'rails'],
  date: ['roster', 'twice', 'cert', 'selection'],
  team: ['roster', 'cert', 'files', 'twice', 'selection', 'mysql'],
} satisfies Record<string, Danger[]>

const start = '2027-08-02'
/** CPU 2つのDBの、1日の延長サポートの料金（ドル）。6月の30日分の請求から求める。 */
export const bill = { hours: 1440, dollars: 172.8 }
const perDay = bill.dollars / 30

/** 選んだ順に、残りは見つけた順に、8月2日から1つずつ対応したときの期間と結果 */
export function plan(chosen: readonly Danger[]) {
  const days = workdays.filter((d) => d >= start)
  let used = 0
  const rows = [...chosen, ...dangers.map((d) => d.id).filter((id) => !chosen.includes(id))].map((id) => {
    const danger = dangers.find((d) => d.id === id)!
    const from = days[used]
    used += danger.days
    const to = days[used - 1]
    const by = 'by' in danger ? danger.by : undefined
    const late = !!by && to > by
    const note =
      'by' in danger
        ? late
          ? danger.late
          : '間に合う'
        : id === 'files'
          ? `終わるまで、書類はサーバー1台にしかない`
          : id === 'mysql'
            ? `8月1日から終わるまでの追加料金は約${Math.round(perDay * (daysTo('2027-08-01', to) + 1))}ドル`
            : '終わるまで、新しい脆弱性の修正版が出ない'
    return { id, name: danger.name, from, to, by, late, note }
  })
  const late = rows.filter((r) => r.late).length
  const files = dateName(rows.find((r) => r.id === 'files')!.to)
  return {
    rows,
    late,
    text: late
      ? `期限のある4件${late === 4 ? 'は、どれも' : `のうち、${late}件が`}間に合いません。書類のファイルをコピーできるのは${files}です。`
      : `期限のある4件はどれも間に合います。書類のファイルをコピーできるのは${files}です。`,
  }
}
