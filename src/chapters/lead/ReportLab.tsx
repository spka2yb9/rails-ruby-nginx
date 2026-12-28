import { useState } from 'react'
import { ChartLine, FlaskConical, GitCommitHorizontal, History } from 'lucide-react'
import { Rows } from '../../components/Workshop'
import { Choice, Range } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { StepNav, useStep } from '../../components/Steps'
import { PatchView, SpecBoard } from '../windows/parts'
import {
  behaviors,
  blameAround,
  breakEven,
  cheapest,
  examplesOf,
  foundBy,
  gap,
  hoursOf,
  levels,
  meant,
  pickBehavior,
  pickLevel,
  plans,
  steps,
  type Behavior,
  type Level,
  type Way,
} from '../../labs/lead/report'
import { CodeLines } from './parts'
import source from '../../../examples/event_report/app/models/event_report.rb?raw'

const patches = import.meta.glob<string>('/examples/event_report/{history,steps}/*.diff', { query: '?raw', import: 'default', eager: true })
const stepPatch = (name: string) => patches[`/examples/event_report/${name}.diff`]
const code = source.trimEnd().split('\n')

export function HistoryLab({ value, select }: { value: Behavior; select: (v: Behavior) => void }) {
  const { lines, commit, log, said, tone, verdict } = pickBehavior(value)
  return (
    <Lab
      title="条件が追加された理由を調べる"
      icon={History}
      badge="架空の事例"
      options={<Choice label="調べる動作" options={behaviors} value={value} onChange={select} />}
      tone={tone}
      result={verdict}
    >
      <CodeLines
        label="git blame app/models/event_report.rb の出力（一部）"
        lines={blameAround(lines).map((l) => ({ text: l.text, state: l.on ? 'on' : undefined }))}
      />
      <Rows
        label="見つかった記録"
        columns={['記録', '書かれていること']}
        rows={[
          [`コミット ${commit.hash}（${commit.date}）`, commit.subject + (commit.body ? '。' + commit.body.replaceAll('\n', '') : '（説明はない）')],
          [log[0], log[1]],
          ['主催者の答え', said],
        ]}
      />
      <PatchView patch={stepPatch('history/' + commit.number)} paths={{}} />
    </Lab>
  )
}

export function PinLab({ level, select }: { level: Level; select: (v: Level) => void }) {
  const { examples, missed, branches } = pickLevel(level)
  const found = foundBy(level)
  const lost = found.filter((f) => !f.found).length
  return (
    <Lab
      title="テストに使う予約を増やす"
      icon={FlaskConical}
      badge="実行記録"
      options={<Choice label="テストに使う予約" options={levels} value={level} onChange={select} />}
      tone={lost ? 'bad' : 'good'}
      result={
        lost
          ? `テストは${examples.length > 1 ? examples.length + '件とも' : ''}成功しましたが、5つの変更のうち${lost}つを見逃します。`
          : `テストは${examples.length}件です。5つの変更をすべて見つけられます。`
      }
    >
      <CodeLines
        label="app/models/event_report.rb"
        lines={code.map((text, i) => ({ text, state: missed.includes(i + 1) ? 'missed' : undefined }))}
      />
      <p className="lab-note">
        {missed.length ? `色の付いた${missed.length}行は一度も実行されていません。` : 'すべての行が実行されました。'}
        分岐は{branches[1]}通りのうち{branches[0]}通りを実行しました。
      </p>
      <Rows
        label="動作が変わったことに気づけるか"
        columns={['コードの変更', 'テストの結果']}
        rows={found.map((f) => [f.name, f.found ? '失敗して気づける' : '成功し、見逃す'])}
      />
    </Lab>
  )
}

const W = 620
const H = 230
const MAX = 24
const TOP = 100
const x = (changes: number) => 44 + ((W - 60) * changes) / MAX
const y = (hours: number) => 12 + (H - 44) * (1 - Math.min(hours, TOP) / TOP)

export function DebtLab({ year, years, select }: { year: number; years: number; select: (year: number, years: number) => void }) {
  const total = Math.min(MAX, year * years)
  const best = cheapest(total)
  return (
    <Lab
      title="整理する時間と、整理しない時間を比べる"
      icon={ChartLine}
      badge="シミュレーション"
      options={
        <>
          <Range label="1年に変更する回数" min={0} max={12} value={year} onChange={(v) => select(v, years)} format={(v) => v + '回'} />
          <Range label="使い続ける年数" min={1} max={5} value={years} onChange={(v) => select(year, v)} format={(v) => v + '年'} />
        </>
      }
      result={`${year * years > MAX ? '24回以上変更するなら' : total ? `あと${total}回変更するなら` : 'もう変更しないなら'}、合計の時間が最も短いのは「${best.name}」です。`}
    >
      <figure className="debt-chart">
        <figcaption>
          変更の回数と、整理と調査にかかる時間の合計
          <span>
            {plans.map((p, i) => (
              <small key={p.name}>
                <i className={'tone-' + [4, 1, 0][i]} />
                {p.name}
              </small>
            ))}
          </span>
        </figcaption>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="変更の回数ごとの合計時間。下の表に、選んだ回数の値を示します。">
          {[0, 25, 50, 75, 100].map((h) => (
            <g key={h}>
              <line x1={x(0)} x2={x(MAX)} y1={y(h)} y2={y(h)} className="grid" />
              <text x={x(0) - 7} y={y(h) + 4} textAnchor="end">
                {h}
              </text>
            </g>
          ))}
          {[0, 6, 12, 18, 24].map((n) => (
            <text key={n} x={x(n)} y={H - 10} textAnchor="middle">
              {n}回
            </text>
          ))}
          {plans.map((p, i) => (
            <line key={p.name} x1={x(0)} y1={y(p.cost)} x2={x(MAX)} y2={y(hoursOf(p, MAX))} className={'line-' + i} />
          ))}
          <line x1={x(total)} x2={x(total)} y1={y(TOP)} y2={y(0)} className="now" />
        </svg>
      </figure>
      <Rows
        label={`${total}回変更した場合の時間`}
        columns={['進め方', '最初にかかる時間', '変更ごとに余分にかかる時間', `${total}回分の合計`, '整理しない場合より短くなる回数']}
        rows={plans.map((p, i) => [p.name, p.cost + '時間', p.extra + '時間', hoursOf(p, total) + '時間', i ? breakEven(p) + '回から' : '―'])}
      />
    </Lab>
  )
}

export function StepsLab({ way, select }: { way: Way; select: (v: Way) => void }) {
  const [at, move] = useStep(way, steps.length)
  const small = way === 'steps'
  const now = small ? steps[at - 1] : undefined
  const name = small ? now?.step : 'rewrite'
  const examples = name ? examplesOf(name) : pickLevel('edges').examples
  const failed = examples.filter((e) => !e.passed)
  const [first] = failed
  const accident = failed.filter((e) => !meant.includes(e.name)).length
  const [open, setOpen] = useState('')
  const picked = failed.find((e) => e.name === open) ?? first
  return (
    <Lab
      title="テストを実行しながら整理する"
      icon={GitCommitHorizontal}
      badge="実行記録"
      options={
        <Choice
          label="進め方"
          options={[
            { value: 'steps', label: '小さな手順に分ける' },
            { value: 'rewrite', label: '一度に書き直す' },
          ]}
          value={way}
          onChange={select}
        />
      }
      tone={failed.length ? 'bad' : 'good'}
      result={
        !small
          ? `${examples.length}件のうち${failed.length}件が失敗しました。直したい不具合のテストは${failed.length - accident}件で、残りの${accident}件は変えるつもりのなかった動作です。`
          : failed.length
            ? `${failed.length}件が失敗しました。この手順を取り消し、直前のコミットに戻します。`
            : !now
              ? '8件とも成功しています。ここからコードを整理します。'
              : now.kind === '不具合の修正'
                ? '期待値を変えたテストも含めて、8件とも成功しました。'
                : 'テストを変えずに、8件とも成功しました。'
      }
    >
      {small && <StepNav at={at} last={steps.length} move={move} />}
      {small ? (
        <h3>{now ? `手順${at}　${now.title}（${now.kind}）` : '仕様化テストを追加した時点'}</h3>
      ) : (
        <h3>クラス全体を1つの差分で書き直す</h3>
      )}
      {name && <PatchView patch={stepPatch('steps/' + name)} paths={{}} />}
      <SpecBoard label="RSpecの結果" groups={[{ title: '仕様化テスト', examples: examples.map((e) => ({ ...e, group: '' })) }]} />
      {picked && (
        <>
          {failed.length > 1 && (
            <Choice
              label="失敗の内容"
              options={failed.map((e) => ({ value: e.name, label: e.name }))}
              value={picked.name}
              onChange={setOpen}
            />
          )}
          <Rows
            label={`「${picked.name}」の失敗`}
            columns={['期待した値', '実際の値']}
            rows={[[gap(picked.message).expected, gap(picked.message).got]]}
          />
        </>
      )}
    </Lab>
  )
}
