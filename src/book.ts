import { capacity, capacityPart } from './capacity'
import { investigation, investigationPart } from './investigation'
import { members, memberPart } from './members'
import { servers, serverPart } from './servers'
import { first, next, last } from './foundations'
import type { LessonInfo } from './lesson'
import { windows, windowsPart } from './windows'
import { notices, noticesPart } from './notices'
import { waiting, waitingPart } from './waiting'
import { rollout, rolloutPart } from './rollout'
import { measure, measurePart } from './measure'
import { incident, incidentPart } from './incident'
import { lead, leadPart } from './lead'

export const lessons: LessonInfo[] = [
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

export const parts: { label: string; title: string; items: LessonInfo[] }[] = [
  { label: '第1部', title: '募集ページを初めて開く', items: lessons.slice(0, 5) },
  { label: '第2部', title: '最初の予約を受け付ける', items: lessons.slice(5, 11) },
  { label: '第3部', title: memberPart, items: members },
  { label: '第4部', title: serverPart, items: servers },
  { label: '第5部', title: investigationPart, items: investigation },
  { label: '第6部', title: capacityPart, items: capacity },
  { label: '第7部', title: windowsPart, items: windows },
  { label: '第8部', title: noticesPart, items: notices },
  { label: '第9部', title: waitingPart, items: waiting },
  { label: '第10部', title: rolloutPart, items: rollout },
  { label: '第11部', title: measurePart, items: measure },
  { label: '第12部', title: incidentPart, items: incident },
  { label: '第13部', title: leadPart, items: lead },
]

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
  12: ['3/0', '8/0', '10/0'],
  13: ['5/1', '11/0', '12/1'],
  14: ['1/1', '10/0', '13/1'],
  15: ['9/0', '13/1', '14/1'],
  16: ['8/0', '12/1', '13/1', '15/1'],
  17: ['5/1', '10/1', '13/2', '15/2', '16/3'],
  18: ['2/0', '13/1', '16/0', '17/2'],
  19: ['2/0', '4/0', '6/0', '18/1'],
  20: ['3/0', '7/0', '18/3', '19/3'],
  21: ['18/1', '19/1', '20/0', '20/2'],
  22: ['3/0', '20/1', '20/2', '21/3'],
  23: ['17/2', '18/0', '19/2', '21/2', '22/2'],
  24: ['5/0', '9/0', '17/1', '23/3'],
  25: ['5/1', '11/0', '13/1', '15/2', '24/1'],
  26: ['4/0', '7/0', '25/1', '25/2'],
  27: ['11/0', '15/2', '26/0', '26/1', '26/2', '26/3'],
  28: ['19/0', '19/3', '23/2', '26/2', '27/0', '27/3'],
  29: ['3/0', '12/1', '13/1', '20/0', '22/3', '25/1', '26/1', '28/2'],
  30: ['7/0', '11/0', '25/3', '26/3', '27/2', '27/4', '29/2'],
  31: ['6/0', '9/2', '11/0', '15/0', '15/1', '30/1'],
  32: ['6/1', '9/0', '12/0', '15/2', '25/1', '31/1'],
  33: ['9/0', '15/1', '29/3', '31/2'],
  34: ['15/1', '20/0', '31/4', '32/2', '33/1'],
  35: ['15/1', '20/0', '32/2', '33/0', '34/1'],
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
