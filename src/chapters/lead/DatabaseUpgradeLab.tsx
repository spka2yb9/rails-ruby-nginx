import { DatabaseZap } from 'lucide-react'
import { Choice, Range } from '../../components/controls'
import { Bars, Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import {
  arrived,
  databases,
  fixStages,
  LAST,
  moments,
  testsOf,
  warningsOf,
  type FixStage,
  type Moment,
} from '../../labs/lead/mysqlUpgrade'

export interface DatabaseView {
  topic: 'check' | 'switch'
  stage: FixStage
  moment: Moment
  minutes: number
}
const topics = [
  { value: 'check', label: '検査とテスト' },
  { value: 'switch', label: '切り替えと戻し方' },
] as const
const verdict = (passed?: boolean) =>
  passed === undefined ? <td className="lost">実行できない</td> : <td className={passed ? 'kept' : 'lost'}>{passed ? '成功' : '失敗'}</td>

export function DatabaseUpgradeLab({ view, select }: { view: DatabaseView; select: (view: Partial<DatabaseView>) => void }) {
  const { topic, stage, moment, minutes } = view
  const topicChoice = <Choice label="調べること" options={topics} value={topic} onChange={(topic) => select({ topic })} />
  if (topic === 'check') {
    const tests = testsOf(stage)
    return (
      <Lab
        title="同じアプリをMySQL 8.0と8.4で動かす"
        icon={DatabaseZap}
        badge="実行記録"
        options={
          <>
            {topicChoice}
            <Choice label="直した所" options={fixStages} value={stage} onChange={(stage) => select({ stage })} />
          </>
        }
        tone={tests.fit ? 'good' : 'bad'}
        result={tests.result}
      >
        <p className="lab-note">MySQL Shellの検査が出した警告</p>
        <Rows label="MySQL Shellの検査が出した警告" columns={['種類', '対象', '内容']} rows={warningsOf(stage)} />
        <p className="lab-note">同じテストの結果</p>
        <table className="verdicts sessions" aria-label="テストの結果">
          <thead>
            <tr>
              <th>テスト</th>
              <th>MySQL 8.0</th>
              <th>MySQL 8.4</th>
            </tr>
          </thead>
          <tbody>
            {tests.rows.map((row) => (
              <tr key={row.name}>
                <td>{row.name}</td>
                {verdict(row.old)}
                {verdict(row.next)}
              </tr>
            ))}
          </tbody>
        </table>
        {tests.errors.length > 0 && (
          <ul className="failures" aria-label="MySQL 8.4のエラー">
            {tests.errors.map((error) => (
              <li key={error}>
                MySQL 8.4のエラー
                <code>{error}</code>
              </li>
            ))}
          </ul>
        )}
      </Lab>
    )
  }
  const { rows, result, fit } = databases(moment, minutes)
  return (
    <Lab
      title="コピーを8.4に更新し、本番と入れ替える"
      icon={DatabaseZap}
      badge="シミュレーション"
      options={
        <>
          {topicChoice}
          <Choice label="いつの状態か" options={moments} value={moment} onChange={(moment) => select({ moment })} />
          {moment === 'after' && (
            <Range
              label="切り替えてからの時間"
              min={0}
              max={LAST}
              step={10}
              value={minutes}
              onChange={(minutes) => select({ minutes })}
              format={(v) => (v < 60 ? `${v}分` : `${Math.floor(v / 60)}時間${v % 60 ? `${v % 60}分` : ''}`)}
            />
          )}
        </>
      }
      tone={fit ? 'good' : 'bad'}
      result={result}
    >
      <Rows label="2つのDB" columns={['MySQL', 'DBの名前', '申し込み', '状態']} rows={rows} />
      {moment === 'after' && (
        <Bars label="前のDBにない申し込み" unit="件" max={arrived(LAST)} rows={[{ label: '切り替えた後の分', parts: [{ name: '件数', value: arrived(minutes) }] }]} />
      )}
      <p className="assumption">AWSの資料をもとにした図です。申し込みの件数は仮の値で、朝は1時間ごとに増えるとして計算しています。</p>
    </Lab>
  )
}
