import { Fragment, useState, type ReactNode } from 'react'
import { RotateCcw, type LucideIcon } from 'lucide-react'
import { CodeInput } from '../../components/Task'
import { Choice } from '../../components/controls'
import { Execute } from '../../components/Workshop'
import { useRunner } from '../../labs/useRunner'
import {
  blockGroups,
  lookInput,
  readLook,
  returns,
  settled,
  shapeText,
  type Look,
  type ScriptSet,
  type Shape,
} from '../../labs/ruby/look'
import './ruby.css'

/** 選んでいるコードと、読者が書き換えた内容を持つ。本文のボタンでは、play で選ぶと同時に実行する。 */
export function useScripts<K extends string>(set: ScriptSet<K>, first: NoInfer<K>) {
  const [key, setKey] = useState<K>(first)
  const [drafts, setDrafts] = useState<Partial<Record<K, string>>>({})
  const runner = useRunner()
  const original = set.scripts[key].code
  const code = drafts[key] ?? original
  const write = (text?: string) => {
    runner.finish()
    setDrafts({ ...drafts, [key]: text })
  }
  return {
    set,
    key,
    code,
    runner,
    changed: code !== original,
    choose(next: K) {
      runner.finish()
      setKey(next)
    },
    edit: (text: string) => write(text),
    reset: () => write(),
    run: () => runner.run(lookInput(set, code)),
    play(next: K) {
      setKey(next)
      setDrafts({ ...drafts, [next]: undefined })
      runner.run(lookInput(set, set.scripts[next].code))
    },
  }
}

/** 左でコードを選ぶか書き換えて実行し、右で出力と動きを見る実習。 */
export function RubyLab<K extends string>({
  title,
  icon: Icon,
  lab,
  legend = 'コード',
  options,
  even,
  view,
}: {
  title: string
  icon: LucideIcon
  lab: ReturnType<typeof useScripts<K>>
  legend?: string
  options?: ReactNode
  /** 結果の表が広い実習は、幅1900px以上でも左右を同じ幅にする */
  even?: boolean
  /** 出力の下に表示する図や表 */
  view?: (look: Look) => ReactNode
}) {
  const { set, key, code, runner } = lab
  const { result, busy } = runner
  const look = result?.version ? readLook(result) : undefined
  return (
    <section className="surface request-lab rb-lab" aria-label={title}>
      <div className="panel-head bar">
        <h2 className="panel-title">
          <Icon />
          {title}
        </h2>
        <span className="badge actual">ブラウザで実行</span>
      </div>
      <div className="draw-options">
        <Choice
          label={legend}
          value={key}
          onChange={lab.choose}
          options={(Object.keys(set.scripts) as K[]).map((value) => ({ value, label: set.scripts[value].label }))}
        />
        {options}
      </div>
      <div className={even ? 'rb-sides even' : 'rb-sides'}>
        <div>
          <div className="task rb-code">
            <ol aria-hidden>
              {code.split('\n').map((_, i) => (
                <li key={i} className={look?.error?.line === i + 1 ? 'bad' : undefined}>
                  {i + 1}
                </li>
              ))}
            </ol>
            <CodeInput label={`${title}のコード`} lang="rb" value={code} disabled={busy} onChange={lab.edit} />
          </div>
          <div className="rb-run">
            <Execute runner={runner} label="Rubyを実行" execute={lab.run} />
            <button className="plain" disabled={!lab.changed || busy} onClick={lab.reset}>
              <RotateCcw size={14} />
              元に戻す
            </button>
          </div>
        </div>
        <div className="rb-result" aria-live="polite">
          {look ? (
            <>
              <Output look={look} />
              {view?.(look)}
            </>
          ) : busy ? (
            <p>Rubyを実行しています…</p>
          ) : result?.error ? (
            <p role="alert" className="bad">
              {result.error}
            </p>
          ) : (
            <>
              <h3>結果を予想する</h3>
              <p>{set.scripts[key].ask}</p>
              <p>「Rubyを実行」を押すと、ここに出力が表示されます。コードは書き換えてから実行することもできます。</p>
            </>
          )}
        </div>
      </div>
    </section>
  )
}

/** 出力を、出力したコードの行番号と並べる。途中で止まったときは、例外と場所を続ける。 */
function Output({ look: { out, error, events } }: { look: Look }) {
  // 回数だけを数える実習のコードは、何も出力しない。
  if (!out.length && !error && events.some((e) => e.t === 'fact')) return
  return (
    <>
      <h3>出力</h3>
      {out.length > 0 ? (
        <ol className="rb-out">
          {out.map((o, i) => (
            <li key={i}>
              <span>{o.line}</span>
              <pre>{o.text}</pre>
            </li>
          ))}
        </ol>
      ) : (
        !error && <p>出力はありません。</p>
      )}
      {error && (
        <div role="alert" className="rb-error">
          <b>{error.name}</b>
          {error.line && <span>{error.line}行目</span>}
          {error.from && <span>{error.from}行目から呼び出し</span>}
          <pre>{error.text}</pre>
        </div>
      )}
    </>
  )
}

const Cell = ({ shape }: { shape: Shape | null }) => <td>{shapeText(shape)}</td>

/** ブロックが1回ごとに受け取った値、返した値、変わった変数を並べる。 */
export function Blocks({ look }: { look: Look }) {
  return blockGroups(look.events).map(({ line, steps, given, changed }) => (
    <div key={line}>
      <h3>
        {line}行目のブロック（{steps.length}回）
      </h3>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {given.map((name) => (
                <th key={name}>{name}</th>
              ))}
              {/* 予約の名前とメモが入る列を広くするため、見出しは2行にする。 */}
              <th>
                ブロックの
                <br />
                戻り値
              </th>
              {changed.map((name) => (
                <th key={name}>
                  その後の{' '}
                  <br />
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {steps.map((s, i) => (
              <tr key={i} className={s.raised ? 'mismatch' : undefined}>
                {given.map((name) => (
                  <Cell key={name} shape={s.args[name]} />
                ))}
                {s.raised ? <td>{s.raised}</td> : <Cell shape={s.value} />}
                {changed.map((name) => (
                  <Cell key={name} shape={settled(s, name)} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  ))
}

/** 呼び出されたメソッドが受け取った引数と、戻り値か例外を並べる。after を付けると、終わった後の引数も並べる。 */
export function Calls({ look, after }: { look: Look; after?: boolean }) {
  const calls = returns(look.events)
  return calls.map((c, i) => {
    const same = calls.filter((d) => d.name === c.name)
    return (
      <div key={i} className="rb-call">
        <h3>
          <code>{c.name}</code> の{same.length > 1 && `${same.indexOf(c) + 1}回目の`}呼び出し
        </h3>
        <dl>
          {Object.keys(c.args).map((name) => (
            <Fragment key={name}>
              <div>
                <dt>受け取った {name}</dt>
                <dd>{shapeText(c.args[name])}</dd>
              </div>
              {after && (
                <div>
                  <dt>終わった後の {name}</dt>
                  <dd>{shapeText(c.after[name])}</dd>
                </div>
              )}
            </Fragment>
          ))}
          {(c.raised || c.name !== 'initialize') && (
            <div>
              <dt>{c.raised ? '例外' : '戻り値'}</dt>
              <dd>{c.raised ?? shapeText(c.value)}</dd>
            </div>
          )}
        </dl>
      </div>
    )
  })
}

/** Struct か Data のオブジェクトが入っている変数の中身 */
export function Contents({ look }: { look: Look }) {
  return Object.entries(look.vars).map(([name, shape]) =>
    typeof shape === 'object' && 'c' in shape ? (
      <div key={name} className="rb-call">
        <h3>
          変数 <code>{name}</code> の中身
        </h3>
        <dl>
          {shape.h.map(([key, value]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{shapeText(value)}</dd>
            </div>
          ))}
        </dl>
      </div>
    ) : null,
  )
}
