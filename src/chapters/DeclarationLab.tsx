import { useState } from 'react'
import { ChevronRight, Code2, RotateCcw } from 'lucide-react'
import { breakable } from '../components/breakable'
import { Execute, Workshop } from '../components/Workshop'
import { Choice } from '../components/controls'
import { useRunner } from '../labs/useRunner'
import { methodSource, type MethodExercise } from '../labs/methodRuby'
import { explainCall, full, probes, sampleFor, summary, type View } from '../labs/declarations'

function CallResult({ values }: { values: string[] }) {
  return (
    <div className="receiver-values">
      {values.map((v, i) => {
        const [klass, ok, value, owner] = v.split('|')
        const target = i ? 'event' : 'Event'
        return (
          <div key={target} className={ok === 'true' ? 'found' : ''}>
            <div className="bar">
              <code>{target}.heading</code>
              <span>{ok === 'true' ? value : '呼び出せません'}</span>
            </div>
            <p>
              {target}.class　{klass}
            </p>
            <p>
              {target}.respond_to?(:heading)　{ok}
            </p>
            {ok === 'true' && (
              <p>
                定義元　<code>{owner}</code>
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}

export function RubyMethodLab({ closure }: { closure: boolean }) {
  const runner = useRunner()
  const [code, setCode] = useState(closure ? '"本部"' : 'def heading')
  const [fixed, choose] = useState(false)
  const input: MethodExercise = closure
    ? { lang: 'Ruby', exercise: 'closure', fixed, code }
    : { lang: 'Ruby', exercise: 'receiver', code }
  const lines = methodSource(input)
  function edit(text: string) {
    runner.finish()
    setCode(text)
  }
  const result = runner.result
  const values = result?.version && result.text ? result.text.split('\n') : null
  return (
    <div className="method-ruby">
      <Workshop
        label={closure ? 'ラムダを後から呼び出す' : 'クラスとインスタンスに対してheadingを呼び出す'}
        mode="ブラウザで実行"
        left={
          <>
            <div className="row" role="group" aria-label={closure ? 'ラムダの書き方' : 'headingの定義'}>
              {closure
                ? ['prefixを使う', 'prefixを使わない'].map((name, i) => (
                    <button
                      key={name}
                      aria-pressed={fixed === Boolean(i)}
                      onClick={() => {
                        runner.finish()
                        choose(Boolean(i))
                      }}
                    >
                      {name}
                    </button>
                  ))
                : ['def heading', 'def self.heading'].map((text) => (
                    <button key={text} aria-pressed={code.trim() === text} onClick={() => edit(text)}>
                      {text}
                    </button>
                  ))}
            </div>
            <div className="method-program">
              {lines.map((line, i) => (
                <div key={i}>
                  <span aria-hidden>{i + 1}</span>
                  {i === (closure ? 6 : 1) ? (
                    <label>
                      {closure ? 'prefix = ' : '  '}
                      <input
                        spellCheck={false}
                        aria-label={closure ? '2回目に使うprefixの値' : 'headingを定義する行'}
                        maxLength={32}
                        value={code}
                        onChange={(e) => edit(e.target.value)}
                      />
                    </label>
                  ) : (
                    <code>{line}</code>
                  )}
                </div>
              ))}
            </div>
            <Execute runner={runner} label="Rubyを実行" execute={() => runner.run(input)} />
          </>
        }
        right={
          <div className="method-observe" aria-live="polite">
            <h3>{closure ? 'どの時点のprefixが使われるか' : 'どちらに対して呼び出せるか'}</h3>
            {result?.error ? (
              <p role="alert" className="method-error">
                {result.error}
              </p>
            ) : values ? (
              closure ? (
                <>
                  <div className="closure-values">
                    {['first', 'second', 'event.heading'].map((name, i) => (
                      <div key={name}>
                        <code>{name}</code>
                        <span>{values[i]}</span>
                      </div>
                    ))}
                  </div>
                  <p>
                    label のクラスは <code>{values[3]}</code> です。
                  </p>
                  <p>
                    {fixed
                      ? 'ラムダの中に "受付" と直接書いたので、prefix を変えても結果は同じです。'
                      : 'ラムダは呼び出されるたびに、その時点の prefix を参照します。second と event.heading では7行目で代入した値を使います。'}
                  </p>
                </>
              ) : (
                <>
                  <CallResult values={values} />
                  <p>
                    {values[0].includes('|true|')
                      ? 'self を付けて定義すると、クラスの Event に対して heading を呼び出せます。'
                      : 'Event.new で作った event に対して heading を呼び出せました。次は def self.heading を試してみましょう。'}
                  </p>
                </>
              )
            ) : (
              result?.text ||
              (runner.busy ? (
                'Rubyを実行しています…'
              ) : (
                <>
                  <p>
                    {closure
                      ? '1回目の呼び出しの後、7行目で prefix に別の値を代入します。2回目も同じ見出しになるでしょうか。'
                      : '大文字で始まる Event はクラス、小文字の event は Event.new で作ったインスタンスです。'}
                  </p>
                  <div className="method-questions">
                    {(closure
                      ? ['first', 'second', 'event.heading']
                      : ['Event.heading', 'event.heading']
                    ).map((x) => (
                      <div key={x}>
                        <code>{x}</code>
                        <span>？</span>
                      </div>
                    ))}
                  </div>
                  <p>
                    結果を予想してから「Rubyを実行」を押してください。左のコードの入力欄は書き換えられます。
                  </p>
                </>
              ))
            )}
          </div>
        }
      />
    </div>
  )
}

export function DeclarationsLab({ view, select }: { view: View; select: (v: View) => void }) {
  const data = sampleFor(view)
  const selected = data[view.call]
  const [, expression, code] = probes.find(([key]) => key === view.call)!
  const method = selected.method
  const scopeLine =
    view.scope === 'concern'
      ? 'include ForRoster'
      : view.scope === 'direct'
        ? 'scope :confirmed, -> { where(status: "confirmed") }'
        : '# confirmed の定義なし'
  return (
    <section className="surface declaration-lab" aria-label="関連付けとスコープの実行記録">
      <div className="bar panel-head">
        <h2 className="panel-title">
          <Code2 />
          モデルの宣言と呼び出しの結果
        </h2>
        <span className="badge record">Active Recordの実行記録</span>
      </div>
      <div className="declare-grid">
        <div>
          <h3>モデルに書く宣言</h3>
          <div className="declarations">
            <code>class Event &lt; ActiveRecord::Base</code>
            <label>
              <input
                type="checkbox"
                checked={view.many}
                onChange={(e) => select({ ...view, many: e.target.checked })}
              />
              <code>has_many :reservations</code>
            </label>
            <code>end</code>
            <code>class Reservation &lt; ActiveRecord::Base</code>
            <label>
              <input
                type="checkbox"
                checked={view.one}
                onChange={(e) => select({ ...view, one: e.target.checked })}
              />
              <code>belongs_to :event</code>
            </label>
            <code className="scope-line">{scopeLine}</code>
            <code>end</code>
          </div>
          <Choice
            label="confirmedの定義"
            value={view.scope}
            onChange={(scope) => select({ ...view, scope })}
            options={[
              { label: 'なし', value: 'none' },
              { label: 'モデルに書く', value: 'direct' },
              { label: 'モジュールに書く', value: 'concern' },
            ]}
          />
        </div>
        <div>
          <h3>実行する式を選ぶ</h3>
          <p>event はイベント7、reservation は2番の予約です。式の全体は下に表示します。</p>
          <div className="probe-choices">
            {probes.map(([key, label]) => (
              <button
                key={key}
                onClick={() => select({ ...view, call: key })}
                aria-pressed={view.call === key}
              >
                <code>{breakable(label)}</code>
                <span className={data[key].missing ? 'missing' : ''}>{summary(data[key])}</span>
                <ChevronRight size={14} />
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="probe-output" aria-live="polite">
        <div>
          <h3>実行した式</h3>
          <pre>{breakable(code)}</pre>
          {selected.missing ? (
            <div className="probe-failure">NoMethodError　{selected.missing}</div>
          ) : (
            <div className="probe-value">
              {Array.isArray(selected.value) ? summary(selected) : selected.value}
            </div>
          )}
          <p>{explainCall(data, view.call)}</p>
        </div>
        <div>
          <h3>この式で発行したSQL</h3>
          {selected.sql.length ? (
            <pre className="sql-excerpt">
              {selected.sql
                .map((sql) => sql.replaceAll(/ (FROM|WHERE|ORDER BY|LIMIT|AND) /g, '\n$1 '))
                .join('\n')}
            </pre>
          ) : (
            <p>SQLは発行されていません。</p>
          )}
          {method && (
            <div className="probe-definition">
              <h4>定義元　{expression}</h4>
              <code>{method.owner}</code>
              <code>
                {breakable(method.file)}:{method.line}
              </code>
              <code>{method.source}</code>
            </div>
          )}
        </div>
      </div>
      <div className="bar probe-foot">
        <span>1番はキャンセル済み、4番は写真教室の予約です。</span>
        <button className="plain" onClick={() => select({ ...full, call: 'roster' })}>
          <RotateCcw size={14} />
          最初の状態に戻す
        </button>
      </div>
    </section>
  )
}
