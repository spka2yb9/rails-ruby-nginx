import { Languages, ListChecks, RefreshCw, Search, Timer } from 'lucide-react'
import { CodeBlock } from '../../components/code'
import { Bars, Journey, Lab } from '../../components/Lab'
import { Choice } from '../../components/controls'
import { Rows } from '../../components/Workshop'
import { Verdicts } from '../waiting/parts'
import {
  against,
  comparisons,
  costBars,
  describeCost,
  describePage,
  describeSpelling,
  describeSync,
  describeTitles,
  guards,
  inputs,
  kinds,
  pageBars,
  pageSql,
  pageWays,
  pageWords,
  ranges,
  rules,
  scenes,
  shapes,
  sizes,
  spellingRows,
  syncBeats,
  syncEnd,
  syncLanes,
  titleRows,
  wordData,
  type Comparison,
  type Guard,
  type Input,
  type Kind,
  type PageWay,
  type PageWord,
  type Range,
  type Rule,
  type Scene,
  type Shape,
  type Size,
} from '../../labs/growth/words'
import '../models/models.css'
import './words.css'

export interface PageView {
  way: PageWay
  word: PageWord
}
export function PageLab({ view, select }: { view: PageView; select: (v: PageView) => void }) {
  const [text, tone] = describePage(view.way, view.word)
  return (
    <Lab
      title="5万件のイベントを検索する"
      icon={Search}
      badge="実行記録"
      options={
        <>
          <Choice label="検索語" options={pageWords} value={view.word} onChange={(word) => select({ ...view, word })} />
          <Choice label="検索の方法" options={pageWays} value={view.way} onChange={(way) => select({ ...view, way })} />
        </>
      }
      tone={tone}
      result={text}
    >
      <div className="sql-rows">
        <CodeBlock title="最初の20件を取得するSQL" lang="sql" code={pageSql(view.way, view.word)} />
        <Bars label={`「${view.word}」の20件を取得するために読んだ行`} unit="行" max={wordData.total} rows={pageBars(view.word)} />
      </div>
    </Lab>
  )
}

export interface TitlesView {
  input: Input
  shape: Shape
  kind: Kind
}
export function TitlesLab({ view, select }: { view: TitlesView; select: (v: TitlesView) => void }) {
  const [text, tone] = describeTitles(view.input, view.shape, view.kind)
  return (
    <Lab
      title="インデックスに登録された語を調べる"
      icon={ListChecks}
      badge="実行記録"
      options={
        <>
          <Choice label="入力" options={inputs} value={view.input} onChange={(input) => select({ ...view, input })} />
          <Choice label="検索語の書き方" options={shapes} value={view.shape} onChange={(shape) => select({ ...view, shape })} />
          <Choice label="インデックス" options={kinds} value={view.kind} onChange={(kind) => select({ ...view, kind })} />
        </>
      }
      tone={tone}
      result={text}
    >
      <p className="word-query">
        <code>WHERE MATCH(title) {against(view.input, view.shape)}</code>
      </p>
      <div className="scroll">
        <table className="mark-table word-titles" aria-label="イベント名と登録された語">
          <thead>
            <tr>
              <th>イベント名</th>
              <th>登録された語</th>
              <th>結果</th>
            </tr>
          </thead>
          <tbody>
            {titleRows(view.input, view.shape, view.kind).map((r) => (
              <tr key={r.title}>
                <td>{r.title}</td>
                <td>
                  {r.tokens.map((t, i) => (
                    <i key={i} className={t.used ? 'used' : undefined}>
                      {t.text}
                    </i>
                  ))}
                </td>
                <td className={r.mark && (r.mark === '見つかった' ? 'hit' : 'wrong')}>{r.mark}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Lab>
  )
}

export interface SpellingView {
  rule: Rule
  comparison: Comparison
}
export function SpellingLab({ view, select }: { view: SpellingView; select: (v: SpellingView) => void }) {
  const [text, tone] = describeSpelling(view.rule, view.comparison)
  return (
    <Lab
      title="同じ語とみなす表記を調べる"
      icon={Languages}
      badge="実行記録"
      options={
        <>
          <Choice label="カラム" options={rules} value={view.rule} onChange={(rule) => select({ ...view, rule })} />
          <Choice
            label="比べ方"
            options={comparisons}
            value={view.comparison}
            onChange={(comparison) => select({ ...view, comparison })}
          />
        </>
      }
      tone={tone}
      result={text}
    >
      <Verdicts
        label="入力した語と保存されている文字列"
        columns={['探す語', '保存されている文字列', '期待する結果', '検索の結果']}
        rows={spellingRows(view.rule, view.comparison).map((r) => ({
          cells: [r.input, r.kept, r.same ? '見つかる' : '見つからない', r.hit ? '見つかった' : '見つからなかった'],
          fit: r.fit,
        }))}
      />
    </Lab>
  )
}

export interface SyncView {
  scene: Scene
  guard: Guard
}
export function SyncLab({ view, select }: { view: SyncView; select: (v: SyncView) => void }) {
  const { scene, guard } = view
  const [text, tone] = describeSync(scene, guard)
  const end = syncEnd(scene, guard)
  return (
    <Lab
      title="変更したイベント名をOpenSearchへ送る"
      icon={RefreshCw}
      badge="実行記録"
      options={
        <>
          <Choice label="イベント名を変更する状況" options={scenes} value={scene} onChange={(next) => select({ ...view, scene: next })} />
          <Choice label="送信の方法" options={guards[scene]} value={guard} onChange={(next) => select({ ...view, guard: next })} />
        </>
      }
      tone={tone}
      result={text}
    >
      <Journey
        id={scene + guard}
        names={syncLanes[scene]}
        beats={syncBeats(scene, guard)}
        start="MySQLとOpenSearchには「夜の天体観測会」が保存されています。"
      >
        {(_, last) => (
          <Rows
            label="最後に保存されている名前"
            columns={['MySQL', 'OpenSearch']}
            rows={last ? [[end.mysql, end.search]] : []}
            empty="最後まで進めると、保存されている名前を表示します"
          />
        )}
      </Journey>
    </Lab>
  )
}

export interface CostView {
  size: Size
  range: Range
  word: PageWord
}
export function CostLab({ view, select }: { view: CostView; select: (v: CostView) => void }) {
  const { size, range, word } = view
  const [text, tone] = describeCost(size, range, word)
  return (
    <Lab
      title="件数と範囲を変えて検索の時間を比べる"
      icon={Timer}
      badge="実行記録"
      options={
        <>
          <Choice label="登録したイベント" options={sizes} value={size} onChange={(next) => select({ ...view, size: next })} />
          <Choice label="検索する範囲" options={ranges} value={range} onChange={(next) => select({ ...view, range: next })} />
          <Choice label="検索語" options={pageWords} value={word} onChange={(next) => select({ ...view, word: next })} />
        </>
      }
      tone={tone}
      result={text}
    >
      <Bars label={`「${word}」の検索にかかった時間`} unit="ミリ秒" rows={costBars(size, range, word)} />
    </Lab>
  )
}
