import { ArrowLeftRight, KeyRound, Link2, ListChecks, LogIn, ShieldCheck, UserX } from 'lucide-react'
import { CodeBlock } from '../../components/code'
import { Check, Choice, Range } from '../../components/controls'
import { Journey, Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import { Verdicts } from '../waiting/parts'
import {
  approaches,
  checks,
  countOwn,
  describeChecks,
  describeCode,
  describeExchange,
  describeFlow,
  describePhish,
  describeReuse,
  describeStops,
  describeWay,
  exchange,
  exchanges,
  flowBeats,
  flows,
  jobOf,
  jobs,
  match,
  methods,
  passed,
  phish,
  reuse,
  shownCode,
  stops,
  timeline,
  tryChecks,
  validCodes,
  ways,
  windows,
  type CheckId,
  type Exchange,
  type Flow,
  type JobId,
  type Method,
  type StopId,
  type Way,
  type Window,
} from '../../labs/design/clubLogin'
import './clubLogin.css'

/** 選んだ項目の並びを、付け外しする。 */
const toggle = <T extends string>(on: readonly T[], id: T, checked: boolean) =>
  checked ? [...on, id] : on.filter((v) => v !== id)

export function FlowLab({ flow, select }: { flow: Flow; select: (v: Flow) => void }) {
  const { beats, holders } = flowBeats(flow)
  return (
    <Lab
      title="ログインを確認するまでの流れ"
      icon={LogIn}
      badge="実行記録"
      options={<Choice label="ログインの方法" options={flows} value={flow} onChange={select} />}
    >
      <Journey
        id={flow}
        names={['ブラウザ', '予約サービス', 'ツドイ']}
        beats={beats}
        start="「次へ」を押すと、ログインの画面を開いた所から1つずつ進みます。"
      >
        {(_, end) =>
          end && (
            <div role="status" className="race-result">
              <p className={holders.includes('events') ? 'bad' : 'good'}>{describeFlow(flow)}</p>
            </div>
          )
        }
      </Journey>
    </Lab>
  )
}

export function ExchangeLab({ id, select }: { id: Exchange; select: (v: Exchange) => void }) {
  const { ok, request, response } = exchange(id)
  return (
    <Lab
      title="認可コードをツドイへ送る"
      icon={ArrowLeftRight}
      badge="実行記録"
      options={<Choice label="送り方" options={exchanges} value={id} onChange={select} />}
      tone={ok ? 'good' : undefined}
      result={describeExchange[id]}
    >
      <CodeBlock title={id === 'again' ? '2回目に送ったリクエスト' : '送ったリクエスト'} lang="txt" code={request} />
      <CodeBlock title="ツドイが返した結果" lang="txt" code={response} />
    </Lab>
  )
}

/** codeOnly を付けると、認可コードを送るログインと、それを止める2つの確認だけにする。 */
export function CheckLab({ on, select, codeOnly }: { on: readonly CheckId[]; select: (v: CheckId[]) => void; codeOnly?: boolean }) {
  return (
    <Lab
      title={codeOnly ? 'コールバックURLに届いた値を確認する' : '届いたIDトークンも確認する'}
      icon={ShieldCheck}
      badge="実行記録"
      options={checks.slice(0, codeOnly ? 2 : undefined).map(({ id, label }) => (
        <Check key={id} label={label} checked={on.includes(id)} onChange={(v) => select(toggle(on, id, v))} />
      ))}
      tone={passed(on, codeOnly) ? 'bad' : 'good'}
      result={describeChecks(on, codeOnly)}
    >
      <Verdicts
        label="送られた値と結果"
        columns={['予約サービスに送られたもの', '結果']}
        rows={tryChecks(on, codeOnly).map(({ id, name, by, account, reason }) => ({
          fit: id === 'owner' ? !!account : !account,
          cells: [
            <span key="name">
              <small className="club-by">{by}</small>
              {name}
            </span>,
            account ? `${account}としてログインした` : `${reason}の確認で止めた`,
          ],
        }))}
      />
    </Lab>
  )
}

export function WayLab({ way, select }: { way: Way; select: (v: Way) => void }) {
  const rows = match(way)
  return (
    <Lab
      title="どの会員としてログインするか"
      icon={Link2}
      badge="実行記録"
      options={<Choice label="会員を探す条件" options={ways} value={way} onChange={select} />}
      tone={rows.some((r) => r.state === 'taken') ? 'bad' : 'good'}
      result={describeWay(way)}
    >
      <Verdicts
        label="場面ごとの結果"
        columns={['ツドイでログインした人', 'ログインした会員', '開ける名簿']}
        rows={rows.map(({ id, name, person, rosters, state }) => ({
          fit: state === 'fine',
          cells: [
            name,
            person ?? (id === 'first' ? '見つからない。連携の操作を案内する' : '見つからない。ログインさせない'),
            rosters || '―',
          ],
        }))}
      />
    </Lab>
  )
}

export function StopLab({ on, select }: { on: readonly StopId[]; select: (v: StopId[]) => void }) {
  const rows = timeline(on)
  return (
    <Lab
      title="退会した担当者が名簿を開けた時刻"
      icon={UserX}
      badge="実行記録"
      options={stops.map(({ id, label }) => (
        <Check key={id} label={label} checked={on.includes(id)} onChange={(v) => select(toggle(on, id, v))} />
      ))}
      tone={rows.at(-1)!.open ? 'bad' : 'good'}
      result={describeStops(on)}
    >
      <ol className="club-times">
        <li>
          <b>9:50</b>
          <span>ツドイのアカウントでログインした</span>
        </li>
        <li>
          <b>10:00</b>
          <span>退会し、ツドイのアカウントが停止された</span>
        </li>
        {rows.map(({ time, open, text }) => (
          <li key={time} className={open ? 'open' : 'shut'}>
            <b>{time}</b>
            <span>{text}</span>
          </li>
        ))}
      </ol>
    </Lab>
  )
}

export interface CodeView {
  topic: 'clock' | 'reuse' | 'fake'
  window: Window
  offset: number
  recorded: boolean
  method: Method
}
const topics = [
  { value: 'clock', label: '時計のずれ' },
  { value: 'reuse', label: '同じコードの再利用' },
  { value: 'fake', label: '偽のログイン画面' },
] as const
const signed = (offset: number) => (offset ? `${Math.abs(offset)}秒${offset > 0 ? '進んでいる' : '遅れている'}` : 'ずれなし')

export function CodeLab({ view, select }: { view: CodeView; select: (v: CodeView) => void }) {
  const topic = <Choice label="調べること" options={topics} value={view.topic} onChange={(topic) => select({ ...view, topic })} />
  if (view.topic === 'reuse') {
    const rows = reuse(view.recorded)
    return (
      <Lab
        title="同じコードを2回使う"
        icon={KeyRound}
        badge="実行記録"
        options={
          <>
            {topic}
            <Check
              label="使ったコードを記録する"
              checked={view.recorded}
              onChange={(recorded) => select({ ...view, recorded })}
            />
          </>
        }
        tone={rows[1].ok ? 'bad' : 'good'}
        result={describeReuse(view.recorded)}
      >
        <Verdicts
          label="コードを送った結果"
          columns={['コードを送った人', '結果']}
          rows={rows.map(({ who, ok, text }, i) => ({ fit: i === 0 ? ok : !ok, cells: [who, text] }))}
        />
      </Lab>
    )
  }
  if (view.topic === 'fake') {
    const { given, sent, ok } = phish(view.method)
    return (
      <Lab
        title="偽のログイン画面で操作する"
        icon={KeyRound}
        badge="実行記録"
        options={
          <>
            {topic}
            <Choice
              label="本人の確認方法"
              options={methods}
              value={view.method}
              onChange={(method) => select({ ...view, method })}
            />
          </>
        }
        tone={ok ? 'bad' : 'good'}
        result={describePhish(view.method)}
      >
        <div className="http-pair">
          <section>
            <h3>主催者が開いた偽の画面</h3>
            <p className="site-screen">
              <code>https://events.example.net/login</code>
              <br />
              予約サービスのログイン
            </p>
            <h3>偽の画面に渡った値</h3>
            <p className="site-screen">{given.join('、') || 'なし'}</p>
          </section>
          <section>
            <h3>渡った値を本物の予約サービスへ送った結果</h3>
            <p className={ok ? 'site-screen broken' : 'site-screen'}>{sent}</p>
          </section>
        </div>
      </Lab>
    )
  }
  const shown = shownCode(view.window, view.offset)
  return (
    <Lab
      title="スマートフォンに表示されたコードを確認する"
      icon={KeyRound}
      badge="実行記録"
      options={
        <>
          {topic}
          <Range
            label="スマートフォンの時計"
            min={-90}
            max={90}
            step={15}
            value={view.offset}
            onChange={(offset) => select({ ...view, offset })}
            format={signed}
          />
          <Choice
            label="許すずれ"
            options={windows}
            value={view.window}
            onChange={(window) => select({ ...view, window })}
          />
        </>
      }
      tone={shown.accepted ? 'good' : 'bad'}
      result={describeCode(view.window, view.offset)}
    >
      <div className="club-codes">
        <section>
          <h3>スマートフォンに表示されたコード</h3>
          <p className="club-code">{shown.code}</p>
        </section>
        <section>
          <h3>10時0分15秒に、サーバーが受け付けるコード</h3>
          <ol>
            {validCodes(view.window).map(({ offset, code }) => (
              <li key={offset} className={code === shown.code ? 'hit' : undefined}>
                <code>{code}</code>
                <small>{offset ? `${Math.abs(offset)}秒${offset > 0 ? '後' : '前'}の30秒間` : '今の30秒間'}</small>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </Lab>
  )
}

export function JobLab({ job, select }: { job: JobId; select: (v: JobId) => void }) {
  return (
    <Lab
      title="誰がどこまで書くか"
      icon={ListChecks}
      badge="シミュレーション"
      options={<Choice label="届いた依頼" options={jobs} value={job} onChange={select} />}
      result={jobOf(job).choice}
    >
      <Rows
        label="必要なことと、それぞれの方法で書くもの"
        columns={['必要なこと', ...approaches]}
        rows={[...jobOf(job).tasks, ['自分で書くことの数', ...countOwn(job).map((n) => `${n}つ`)]]}
      />
    </Lab>
  )
}
