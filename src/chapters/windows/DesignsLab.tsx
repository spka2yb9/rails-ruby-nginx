import { Boxes, ChartNoAxesColumn, Mail, ToggleLeft } from 'lucide-react'
import { breakable } from '../../components/breakable'
import { CodeBlock } from '../../components/code'
import { Rows } from '../../components/Workshop'
import { Choice, Range } from '../../components/controls'
import { Bars, Lab } from '../../components/Lab'
import {
  describeDesign,
  describeStory,
  designs,
  fileMap,
  passing,
  paths,
  pickSending,
  pickTrial,
  planTotal,
  requests,
  sendingRows,
  smallest,
  stateRows,
  stories,
  targets,
  ways,
  type Design,
  type Plan,
  type Request,
  type Story,
  type Target,
  type Way,
} from '../../labs/windows/designs'
import { PatchView, SpecBoard } from './parts'

const patches: Record<string, string> = import.meta.glob('../../../examples/designs/changes/*.diff', {
  query: '?raw',
  import: 'default',
  eager: true,
})

export interface StateView {
  way: Way
  story: Story
}
export function StateLab({ view, select }: { view: StateView; select: (v: StateView) => void }) {
  const { good, text } = describeStory[view.way][view.story]
  return (
    <Lab
      title="インポートの状態を変更する"
      icon={ToggleLeft}
      badge="実行記録"
      options={
        <>
          <Choice label="状態の保存方法" options={ways} value={view.way} onChange={(way) => select({ ...view, way })} />
          <Choice label="操作" options={stories} value={view.story} onChange={(story) => select({ ...view, story })} />
        </>
      }
      tone={good ? 'good' : 'bad'}
      result={text}
    >
      <Rows
        label="操作ごとのカラムの値と画面の表示"
        columns={['操作', ...(view.way === 'flags' ? ['running', 'failed', 'finished'] : ['state']), '画面の表示', '操作の結果']}
        rows={stateRows(view.way, view.story)}
      />
    </Lab>
  )
}

export interface DesignView {
  design: Design
  request: Request
}
export function DesignLab({ view, select }: { view: DesignView; select: (v: DesignView) => void }) {
  const patch = Object.entries(patches).find(([p]) => p.endsWith(`/${view.request}_${view.design}.diff`))?.[1]
  return (
    <Lab
      title="3つの設計案に同じ仕様変更を加える"
      icon={Boxes}
      badge="実行記録"
      options={
        <>
          <Choice label="設計案" options={designs} value={view.design} onChange={(design) => select({ ...view, design })} />
          <Choice label="仕様変更" options={requests} value={view.request} onChange={(request) => select({ ...view, request })} />
        </>
      }
      result={describeDesign(view.design, view.request)}
    >
      <div className="file-map" role="group" aria-label="ファイルの役割と、変更した行数">
        {fileMap(view.design, view.request).map(({ title, files }, i) => (
          <section key={title}>
            <h3>{title}</h3>
            <small>{!i ? '右の列を呼び出す' : files.length ? '呼び出し元から呼び出される' : '呼び出し元に含まれる'}</small>
            <ul>
              {files.map((f) => (
                <li key={f.file} className={f.change && 'changed'}>
                  <span>{f.name}</span>
                  <code>{breakable(f.file)}</code>
                  {f.change && <b>{f.change}</b>}
                </li>
              ))}
              {!files.length && <li className="none">この案にはない（呼び出し元に書く）</li>}
            </ul>
          </section>
        ))}
      </div>
      {patch && <PatchView patch={patch} paths={paths} />}
      <SpecBoard label="RSpecの結果" groups={[{ title: '予約した後の通知', examples: pickTrial(view.design, view.request).examples }]} />
    </Lab>
  )
}

export function MailboxLab({ target, select }: { target: Target; select: (v: Target) => void }) {
  const { error } = pickSending(target)
  return (
    <Lab
      title="通知の送信先を変える"
      icon={Mail}
      badge="実行記録"
      options={<Choice label="通知の送信先" options={targets} value={target} onChange={select} />}
      tone={error ? 'bad' : 'good'}
      result={
        error
          ? '予約は保存されましたが、通知は届かず、例外が呼び出し元に伝わりました。'
          : '予約が保存され、通知の内容も確認できました。'
      }
    >
      <CodeBlock title="通知を送るコード" lang="rb" code={passing[target]} />
      <Rows label="通知を送った後の状態" columns={['確認した場所', '結果']} rows={sendingRows(target)} />
    </Lab>
  )
}

export function PlanLab({ plan, select }: { plan: Plan; select: (v: Plan) => void }) {
  const least = smallest(plan)
  const none = Object.values(plan).every((n) => !n)
  return (
    <Lab
      title="今後の仕様変更の回数を変える"
      icon={ChartNoAxesColumn}
      badge="シミュレーション"
      options={requests.slice(1).map(({ value, label }) => (
        <Range
          key={value}
          label={label}
          min={0}
          max={6}
          value={plan[value as keyof Plan]}
          onChange={(n) => select({ ...plan, [value]: n })}
          format={(n) => n + '回'}
        />
      ))}
      result={
        none
          ? '仕様変更がなければ、どの案でも変更する行はありません。'
          : least.files.join() === least.lines.join()
            ? `変更するファイルも行も、最も少ないのは${least.files.join('と')}です。`
            : `変更するファイルが最も少ないのは${least.files.join('と')}、行が最も少ないのは${least.lines.join('と')}です。`
      }
    >
      {(['files', 'lines'] as const).map((key) => (
        <Bars
          key={key}
          label={key === 'files' ? '変更するファイルの合計' : '変更する行の合計'}
          unit={key === 'files' ? '個' : '行'}
          rows={designs.map((d) => ({ label: d.label, parts: [{ name: '合計', value: planTotal(d.value, plan)[key] }] }))}
        />
      ))}
      <p className="assumption">「責務と依存の向き」の実習で数えたファイル数と行数が、2回目以降も変わらないと仮定した合計です。同じファイルを2回変更したら、2個と数えます。</p>
    </Lab>
  )
}
