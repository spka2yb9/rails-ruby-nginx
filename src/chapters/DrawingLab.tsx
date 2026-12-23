import { useState } from 'react'
import { ChevronLeft, ChevronRight, Database, FileSearch, ListOrdered, RotateCcw } from 'lucide-react'
import { Execute, Workshop } from '../components/Workshop'
import { Check, Choice } from '../components/controls'
import { useRunner } from '../labs/useRunner'
import { searchPresets, searchSource, type SearchExercise } from '../labs/searchRuby'
import {
  castMeaning,
  counts,
  describe,
  drawingData,
  fileNames,
  pickPage,
  pickTemplate,
  places,
  sqlTotal,
  stepsFor,
  templateMeaning,
  verdict,
  type PageView,
  type Step,
  type TemplateView,
} from '../labs/drawing'
import controller from '../../examples/drawing/roster_controller.rb?raw'
import partial from '../../examples/drawing/views/_reservation.html.erb?raw'

export function SearchLab() {
  const runner = useRunner()
  const [code, setCode] = useState<string>(searchPresets[1])
  const [calls, setCalls] = useState<SearchExercise['calls']>('0')
  const [remember, setRemember] = useState(false)
  const input: SearchExercise = { lang: 'Ruby', exercise: 'search', code, calls, remember }
  const result = runner.result
  const [klass, ...sent] = result?.version && result.text ? result.text.split('\n') : []
  function change(action: () => void) {
    runner.finish()
    action()
  }
  return (
    <div className="method-ruby search-lab">
      <Workshop
        label="検索条件の組み立てとSQLの発行"
        mode="ブラウザで実行"
        left={
          <>
            <div className="search-options">
              <Choice
                label="to_a を呼び出す回数"
                options={(['0', '1', '2'] as const).map((value) => ({ value, label: value + '回' }))}
                value={calls}
                onChange={(value) => change(() => setCalls(value))}
              />
              <Check
                label="取得した結果を保持する"
                checked={remember}
                onChange={(value) => change(() => setRemember(value))}
              />
            </div>
            <Execute runner={runner} label="Rubyを実行" execute={() => runner.run(input)} />
            <div className="method-program">
              {searchSource(input).map((line, i) => (
                <div key={i}>
                  <span aria-hidden>{i + 1}</span>
                  {i === 21 ? (
                    <label>
                      {'list = '}
                      <input
                        spellCheck={false}
                        aria-label="検索条件を組み立てる式"
                        maxLength={130}
                        value={code}
                        onChange={(e) => change(() => setCode(e.target.value))}
                      />
                    </label>
                  ) : (
                    <code>{line}</code>
                  )}
                </div>
              ))}
            </div>
          </>
        }
        right={
          <div className="method-observe" aria-live="polite">
            <h3>記録されたSQL</h3>
            {result?.error ? (
              <p role="alert" className="method-error">
                {result.error}
              </p>
            ) : klass ? (
              <>
                {sent.length ? (
                  <ol className="sent-sql">
                    {sent.map((sql, i) => (
                      <li key={i}>
                        <code>{sql}</code>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="no-sql">SQLは0本です。</p>
                )}
                <p>
                  <code>list.class</code> は <code>{klass}</code> です。
                </p>
                <p>
                  {calls === '0'
                    ? '条件は保持していますが、まだ検索を実行していません。'
                    : calls === '2'
                      ? remember
                        ? '2回目は、1回目に取得した名前をそのまま返しました。'
                        : 'to_a を呼び出すたびに、同じSQLが記録されました。'
                      : 'to_a を呼び出した時点で、条件をつなげたSQLが記録されました。'}
                </p>
              </>
            ) : (
              <p>
                まず to_a を呼び出さずに実行しましょう。次に回数を増やして、SQLの本数を比べます。データベースには接続せず、組み立てたSQLの文字列だけを記録します。
              </p>
            )}
          </div>
        }
      />
    </div>
  )
}

function Listing({
  file,
  code,
  steps,
  current,
}: {
  file: string
  code: string
  steps: Step[]
  current?: Step
}) {
  return (
    <div className="draw-file">
      <h3>{fileNames[file]}</h3>
      <ol>
        {code
          .trimEnd()
          .split('\n')
          .map((line, i) => {
            const used = steps.filter((s) => s.file === file && s.line === i + 1)
            const here = current?.file === file && current.line === i + 1
            const sent = used.reduce((sum, s) => sum + s.sql.length, 0)
            return (
              <li key={i} className={[used.length ? 'used' : '', here ? 'here' : ''].join(' ')}>
                <code>{line || ' '}</code>
                {sent > 0 && <span>SQL {sent}本</span>}
              </li>
            )
          })}
      </ol>
    </div>
  )
}

export function PageLab({ view, select }: { view: PageView; select: (v: PageView) => void }) {
  const steps = stepsFor(view)
  // 条件を選んだ直後は最後まで進めた状態を表示する。「最初から」を押すと1行ずつ進められる。
  const [held, hold] = useState<{ view: PageView; at: number }>()
  const at = held?.view === view ? held.at : steps.length
  const move = (to: number) => hold({ view, at: to })
  const finished = at === steps.length
  const passed = steps.slice(0, at)
  const current = passed.at(-1)
  const sent = passed.reduce((sum, s) => sum + s.sql.length, 0)
  const change = (next: Partial<PageView>) => select({ ...view, ...next })
  return (
    <section className="surface request-lab draw-lab" aria-label="名簿を表示するまでに実行した行とSQL">
      <div className="panel-head bar">
        <h2 className="panel-title">
          <ListOrdered />
          SQLを発行した行
        </h2>
        <span className="badge">Railsの実行記録</span>
      </div>
      <div className="draw-options">
        <Choice
          label="人数の表示方法"
          options={counts}
          value={view.count}
          onChange={(count) => change({ count })}
        />
        {view.count !== 'none' && (
          <Choice
            label="人数を表示する位置"
            options={places}
            value={view.place}
            onChange={(place) => change({ place })}
          />
        )}
        <Check
          label="コントローラーで load を呼び出す"
          checked={view.early}
          onChange={(early) => change({ early })}
        />
      </div>
      <div className="journey">
        <div>
          <Listing
            file="controller"
            code={view.early ? controller.replace('order(:id)', 'order(:id).load') : controller}
            steps={passed}
            current={finished ? undefined : current}
          />
          <Listing
            file="view"
            code={pickPage(view).view}
            steps={passed}
            current={finished ? undefined : current}
          />
          <Listing file="partial" code={partial} steps={passed} current={finished ? undefined : current} />
        </div>
        <div className="journey-result">
          <div className="journey-nav">
            <button onClick={() => move(0)} disabled={at === 0}>
              <RotateCcw size={14} />
              最初から
            </button>
            <button aria-label="1つ前に戻る" disabled={at === 0} onClick={() => move(at - 1)}>
              <ChevronLeft size={16} />
            </button>
            <button className="primary" disabled={finished} onClick={() => move(at + 1)}>
              次へ
              <ChevronRight size={16} />
            </button>
            <button disabled={finished} onClick={() => move(steps.length)}>
              最後まで
            </button>
          </div>
          <p className="journey-now" role="status">
            {finished ? verdict(view) : describe(current)}
          </p>
          <h3>reservationsテーブルに発行したSQL　{sent}本</h3>
          {sent ? (
            <ol className="sent-sql">
              {passed.flatMap((step, i) =>
                step.sql.map((sql) => (
                  <li key={i}>
                    <small>
                      {step.file === 'controller' ? 'コントローラー' : 'ビュー'}の{step.line}行目
                    </small>
                    <code>{sql}</code>
                  </li>
                )),
              )}
            </ol>
          ) : (
            <p>まだ発行していません。</p>
          )}
          {finished && (
            <>
              <h3>人数の表示方法ごとのSQLの本数</h3>
              <ul className="draw-totals">
                {counts.slice(1).map(({ value }) => (
                  <li key={value} aria-current={view.count === value ? 'true' : undefined}>
                    <code>{value}</code>
                    <span>
                      {sqlTotal({
                        count: value,
                        place: view.count === 'none' ? 'before' : view.place,
                        early: view.early,
                      })}
                      本
                    </span>
                  </li>
                ))}
              </ul>
              <p>
                人数を{view.count === 'none' || view.place === 'before' ? '一覧の前' : '一覧の後'}
                に表示し、コントローラーで load を{view.early ? '呼び出す' : '呼び出さない'}場合の本数です。
              </p>
            </>
          )}
        </div>
      </div>
    </section>
  )
}

export function CastLab({ input, select }: { input: string; select: (v: string) => void }) {
  const item = drawingData.casts.find((c) => c.input === input)!
  return (
    <section className="surface request-lab" aria-label="検索に渡した値とSQLを比べる">
      <div className="panel-head bar">
        <h2 className="panel-title">
          <Database />
          検索に渡した値と作られたSQL
        </h2>
        <span className="badge">Railsの実行記録</span>
      </div>
      <div className="cast-inputs" role="group" aria-label="検索に渡す値">
        {drawingData.casts.map((c) => (
          <button key={c.input} aria-pressed={c.input === input} onClick={() => select(c.input)}>
            {c.input}
          </button>
        ))}
      </div>
      <div className="cast-flow">
        <div>
          <h3>Rubyのコード</h3>
          <code>Event.where(id: {item.input})</code>
          <p>渡した値のクラスは {item.klass} です。</p>
        </div>
        <ChevronRight aria-hidden />
        <div>
          <h3>Active Recordが作ったSQL</h3>
          <code>{item.sql}</code>
        </div>
        <ChevronRight aria-hidden />
        <div>
          <h3>見つかったイベントID</h3>
          <code>{item.found.length ? item.found.join(', ') : '0件'}</code>
        </div>
      </div>
      <p className="cast-meaning" role="status">
        {castMeaning(item.input)}
      </p>
    </section>
  )
}

export function TemplateLab({ view, select }: { view: TemplateView; select: (v: TemplateView) => void }) {
  const result = pickTemplate(view)
  const files = [
    ['own', 'app/views/roster/show.html.erb', 'RosterController のビュー'],
    ['parent', 'app/views/member/show.html.erb', '親クラス MemberController のビュー'],
  ] as const
  return (
    <section className="surface request-lab" aria-label="ビューの保存場所と使われるファイルを比べる">
      <div className="panel-head bar">
        <h2 className="panel-title">
          <FileSearch />
          使われるビュー
        </h2>
        <span className="badge">Railsの実行記録</span>
      </div>
      <div className="template-grid">
        <div>
          <Choice
            label="送るリクエスト"
            options={[
              { value: 'html', label: 'GET /events/7/roster' },
              { value: 'json', label: 'GET /events/7/roster.json' },
            ]}
            value={view.format}
            onChange={(format) => select({ ...view, format })}
          />
          <h3>用意するビュー</h3>
          <ol className="template-files">
            {files.map(([key, path, label]) => (
              <li key={key} className={result.chosen === path.replace('app/views/', '') ? 'chosen' : ''}>
                <Check
                  label={path}
                  checked={view[key]}
                  onChange={(value) => select({ ...view, [key]: value })}
                />
                <small>
                  {label}
                  {result.chosen === path.replace('app/views/', '') && '　このビューが使われました'}
                </small>
              </li>
            ))}
          </ol>
        </div>
        <div role="status">
          <h3>結果</h3>
          <dl className="rack-response">
            <div>
              <dt>ステータスコード</dt>
              <dd className={result.status === 200 ? 'ok' : 'stopped'}>{result.status}</dd>
            </div>
            <div>
              <dt>使われたビュー</dt>
              <dd>{result.chosen ? 'app/views/' + result.chosen : 'なし'}</dd>
            </div>
            <div>
              <dt>発生した例外</dt>
              <dd>{result.error ?? 'なし'}</dd>
            </div>
          </dl>
          <p>{templateMeaning(view)}</p>
        </div>
      </div>
    </section>
  )
}
