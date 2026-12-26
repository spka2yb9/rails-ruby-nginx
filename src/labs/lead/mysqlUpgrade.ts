import data from '../../../examples/mysql_upgrade/records.json'

export const mysqlUpgrade = data

export type FixStage = keyof typeof data.stages
export const fixStages: { value: FixStage; label: string }[] = [
  { value: 'as_is', label: '何も直していない' },
  { value: 'indexed', label: 'ユニークインデックスに変更した' },
  { value: 'fixed', label: 'SQLとユーザーも直した' },
]
/** 警告の対象。デフォルト値が変わる設定は1行にまとめ、rootの権限についての通知は省く。 */
export function warningsOf(stage: FixStage) {
  const { found } = data.stages[stage].check
  const has = (check: string) => found.some((f) => f.check === check)
  return [
    ...(has('foreignKeyReferences') ? [['外部キー', 'fk_enrollments_courses', '参照先のcourses.codeがユニークではない']] : []),
    ...(has('authMethodUsage') ? [['ユーザー', 'courses', '認証方式がmysql_native_passwordになっている']] : []),
    ['設定', `${found.filter((f) => f.check === 'sysVarsNewDefaults').length}個`, 'デフォルト値が変わる'],
  ]
}
/** 同じテストを2つのバージョンで実行した結果 */
export function testsOf(stage: FixStage) {
  const { runs } = data.stages[stage]
  const names = runs['8.0'].tests.map((t) => t.name)
  const passed = (version: '8.0' | '8.4', i: number) => (runs[version].tests.length ? !runs[version].tests[i].error : undefined)
  const { schema, tests } = runs['8.4']
  return {
    rows: names.map((name, i) => ({ name, old: passed('8.0', i), next: passed('8.4', i) })),
    errors: [schema, ...tests.map((t) => t.error)].filter((e) => e !== null),
    result: {
      as_is: '検査のエラーは0件ですが、MySQL 8.4ではテーブルを作れず、テストを1件も実行できませんでした。',
      indexed: '外部キーの警告はなくなりました。検査では見つからなかった問題で、テストが1件失敗しています。',
      fixed: 'MySQL 8.0と8.4の両方で、3件のテストが成功しました。残った警告は、デフォルト値が変わる設定だけです。',
    }[stage],
    fit: stage === 'fixed',
  }
}

/* 切り替えと、前のDBに戻した場合に失うもの */
export type Moment = 'before' | 'during' | 'after'
export const moments: { value: Moment; label: string }[] = [
  { value: 'before', label: '切り替える前' },
  { value: 'during', label: '切り替え中' },
  { value: 'after', label: '切り替えた後' },
]
const COUNT = 12408
/** 5時から1時間ごとに届く申し込みの件数（仮の値） */
const PER_HOUR = [6, 24, 60, 90]
export const LAST = PER_HOUR.length * 60
export const arrived = (minutes: number) =>
  Math.round(PER_HOUR.reduce((sum, n, hour) => sum + (n * Math.min(60, Math.max(0, minutes - hour * 60))) / 60, 0))
const clock = (minutes: number) => `${5 + Math.floor(minutes / 60)}時${minutes % 60 ? `${minutes % 60}分` : ''}`
export function databases(moment: Moment, minutes: number) {
  const added = moment === 'after' ? arrived(minutes) : 0
  const count = (n: number) => n.toLocaleString('ja-JP') + '件'
  const [old, next] = {
    before: [
      ['courses-db', '本番。申し込みを保存する'],
      ['courses-db-green-k3x9p2', '本番の変更を反映し続ける'],
    ],
    during: [
      ['courses-db', '書き込みを止める'],
      ['courses-db-green-k3x9p2', '残りの変更を反映する'],
    ],
    after: [
      ['courses-db-old1', '読み取り専用。新しい申し込みは反映されない'],
      ['courses-db', '本番。申し込みを保存する'],
    ],
  }[moment]
  return {
    added,
    rows: [
      ['8.0', old[0], count(COUNT), old[1]],
      ['8.4', next[0], count(COUNT + added), next[1]],
    ],
    fit: moment !== 'during' && !added,
    result:
      moment === 'before'
        ? '本番の変更は、8.4のDBにも続けて反映されています。'
        : moment === 'during'
          ? '両方のDBへの書き込みを止め、残りの変更が反映されるのを待っています。この間の申し込みはエラーになります。'
          : added
            ? `${clock(minutes)}に前のDBへ戻すと、切り替えた後の申し込み${added}件がなくなります。`
            : '切り替えた直後です。前のDBに戻しても、なくなる申し込みはありません。',
  }
}
