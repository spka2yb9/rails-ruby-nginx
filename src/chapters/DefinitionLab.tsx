import { ChevronRight, FileCode2, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { baseTitle, titleSource, titleResult, type titleExample } from '../labs/investigateRuby'
import { Execute } from '../components/Workshop'
import { useRunner } from '../labs/useRunner'

export type Script = typeof titleExample
const examples = [
  ['継承だけ', ''],
  ['include Count', 'include Count'],
  ['prepend Count', 'prepend Count'],
] as const

function MethodOutput({
  text,
  selected,
  show,
}: {
  text: string
  selected?: number
  show: (line: number) => void
}) {
  const { result, definitions, calls } = titleResult(text)
  const enter = calls.filter((c) => c.action === 'call')
  const returned = calls.filter((c) => c.action === 'return')
  const stopped = enter.length < definitions.length
  return (
    <div className="method-output">
      <h3>page.title の戻り値</h3>
      <div className="title-preview">{result}</div>
      <h3>titleを探す順番</h3>
      <div className="method-path">
        {definitions.map(({ owner, line }, i) => (
          <div key={owner}>
            {i > 0 && <ChevronRight size={14} aria-hidden />}
            <button aria-pressed={line === selected} onClick={() => show(line)}>
              {owner}
              <span>{line}行目</span>
            </button>
          </div>
        ))}
      </div>
      <p>クラスやモジュールの名前を選ぶと、左のコードで定義の行を強調表示します。</p>
      <h3>実際に呼び出された順番</h3>
      <div className="method-calls">
        {enter.map((c, i) => (
          <div key={c.owner}>
            <span>{i + 1}</span>
            <code>{c.owner}#title</code>
            <small>self のクラス　{c.receiver}</small>
          </div>
        ))}
      </div>
      <h3>値が返された順番</h3>
      <div className="method-returns">
        {returned.map((c) => (
          <div key={c.owner}>
            <code>{c.owner}</code>
            <span>{c.value}</span>
          </div>
        ))}
      </div>
      <p className="method-summary">
        {stopped
          ? enter.at(-1)?.owner + ' の title が super を呼ばないので、その先の定義は呼び出されません。'
          : '最後に呼ばれたPageの title が、最初に「名簿」を返しました。呼び出し元はこの戻り値を受け取って処理を続けます。'}
      </p>
    </div>
  )
}

export function DefinitionLab({ initial }: { initial: Script }) {
  const runner = useRunner()
  const [script, setScript] = useState({ code: initial.code, mixin: initial.mixin })
  const [selected, show] = useState<number>()
  const source = titleSource(script.mixin, script.code)
  const index = source.indexOf('class Roster < Page')
  function edit(patch: Partial<Script>) {
    runner.finish()
    setScript({ ...script, ...patch })
    show(undefined)
  }
  const result = runner.result
  return (
    <section className="surface definition-lab" aria-label="Rubyのメソッド探索を試す">
      <div className="bar panel-head">
        <h2 className="panel-title">
          <FileCode2 />
          名簿の見出しを作る
        </h2>
        <span className="badge actual">ブラウザで実行</span>
      </div>
      <div className="method-controls">
        <div role="group" aria-label="Countの組み込み方">
          {examples.map(([name, mixin]) => (
            <button key={name} aria-pressed={script.mixin.trim() === mixin} onClick={() => edit({ mixin })}>
              {name}
            </button>
          ))}
        </div>
        <Execute
          runner={runner}
          label="Rubyを実行"
          execute={() => runner.run({ lang: 'Ruby', exercise: 'title', ...script })}
        />
      </div>
      <div className="definition-columns">
        <div>
          <div className="title-source">
            {source.map((line, i) => (
              <div
                key={i === index + 1 ? 'mixin' : i === index + 3 ? 'code' : i}
                className={selected === i + 1 ? 'highlight' : ''}
              >
                <span aria-hidden>{i + 1}</span>
                {i === index + 1 || i === index + 3 ? (
                  <input
                    spellCheck={false}
                    autoComplete="off"
                    key={i === index + 1 ? 'mixin' : 'code'}
                    className={i === index + 1 ? 'mixin-line' : 'return-line'}
                    aria-label={i === index + 1 ? 'Countを組み込む行' : 'Rosterで見出しを返す式'}
                    maxLength={40}
                    placeholder={i === index + 1 ? '# 空欄なら継承だけ' : 'super'}
                    value={i === index + 1 ? script.mixin : script.code}
                    onChange={(e) =>
                      edit(i === index + 1 ? { mixin: e.target.value } : { code: e.target.value })
                    }
                  />
                ) : (
                  <code>{line}</code>
                )}
              </div>
            ))}
          </div>
          <div className="method-edits">
            <button onClick={() => edit({ code: '"当日名簿"' })}>super を外す</button>
            <button onClick={() => edit({ code: baseTitle })}>super を使う</button>
            <button className="plain" onClick={() => edit({ code: baseTitle, mixin: '' })}>
              <RotateCcw size={14} />
              最初のコードに戻す
            </button>
          </div>
        </div>
        <div className="method-inspect" aria-live="polite">
          {result?.version && result.text ? (
            <MethodOutput text={result.text} selected={selected} show={show} />
          ) : (
            <div className="method-intro">
              <h3>{runner.busy ? 'Rubyを実行しています…' : 'どの title が最初に呼ばれるか'}</h3>
              <p>
                最後の行の page.title で、名簿の見出しを作ります。最初に呼ばれる title を予想してから「Rubyを実行」を押してください。
              </p>
              <div className="method-prompt">
                <code>page.title</code>
                <ChevronRight size={18} />
                <span>最初に呼ばれる title</span>
              </div>
              <p>
                左のコードの入力欄は編集できます。上のボタンでCountを組み込むと、見出しに人数を付ける処理が加わります。
              </p>
              {result?.text && <p>{result.text}</p>}
              {result?.error && (
                <p className="method-error" role="alert">
                  {result.error}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
