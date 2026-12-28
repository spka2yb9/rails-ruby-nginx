import { useState } from 'react'
import { ChevronRight, FileClock, RotateCcw, Terminal } from 'lucide-react'
import { Choice } from '../components/controls'
import { Execute, Rows } from '../components/Workshop'
import {
  conclusion,
  entries,
  explainStep,
  filters,
  frames,
  initialQuery,
  moment,
  requestFor,
  type Query,
} from '../labs/investigation'
import { useRunner } from '../labs/useRunner'

export type Stop = ReturnType<typeof moment> | 'response'
export type Position = { query: Query; stop: Stop }
export const start: Position = { query: initialQuery, stop: 'response' }

export function RequestLab({ position, move }: { position: Position; move: (p: Position) => void }) {
  const { query, stop } = position
  const item = requestFor(query)
  const step = item.steps.find((s) => moment(s) === stop)
  const number = query.number
  function change(values: Partial<Query>) {
    const next = { ...query, ...values }
    const keep = requestFor(next).steps.some((s) => moment(s) === stop)
    move({ query: next, stop: keep ? stop : 'response' })
  }
  const response = Array.isArray(item.body)
    ? item.body.map(([id, name]) => id + '番　' + name).join('\n')
    : item.body?.name
      ? number + '番　' + item.body.name
      : '名簿の表示なし'
  return (
    <section className="surface incident" aria-label="名簿の番号検索を再現する">
      <div className="bar panel-head">
        <h2 className="panel-title">
          <FileClock />
          天体観測会（イベントID 7）の名簿検索
        </h2>
        <span className="badge record">Railsの実行記録</span>
      </div>
      <div className="incident-controls">
        <Choice
          label="名簿を開くユーザー"
          options={[
            { value: 'host', label: '主催者' },
            { value: 'other', label: '別の主催者' },
          ]}
          value={query.role}
          onChange={(role) => change({ role })}
        />
        <Choice
          label="検索する予約番号"
          options={filters}
          value={number}
          onChange={(number) => change({ number })}
        />
        <Choice
          label="番号検索のコード"
          options={[
            { value: 'before', label: '修正前' },
            { value: 'after', label: '修正後' },
          ]}
          value={query.version}
          onChange={(version) => change({ version })}
        />
      </div>
      <div className="incident-url" role="status">
        <code>GET {item.path}</code>
        <span className={'http-' + item.status}>HTTP {item.status}</span>
      </div>
      <div className="incident-body">
        <section className="incident-steps">
          <h3>実行した行を順番に見る</h3>
          {item.steps.map((s, i) => {
            const key = moment(s)
            return (
              <button key={key} aria-pressed={stop === key} onClick={() => move({ query, stop: key })}>
                <span>{i + 1}</span>
                {entries[key][0]}
                <ChevronRight size={15} />
              </button>
            )
          })}
          <button aria-pressed={stop === 'response'} onClick={() => move({ query, stop: 'response' })}>
            <span>{item.steps.length + 1}</span>レスポンスを見る
            <ChevronRight size={15} />
          </button>
        </section>
        <div className="incident-detail" aria-live="polite">
          {step ? (
            <>
              <h3>{entries[moment(step)][0]}</h3>
              <div className="incident-code">
                <span>
                  {step.file}　{step.line}行目を実行する直前
                </span>
                <pre>{step.code}</pre>
              </div>
              {step.values.length > 0 && (
                <Rows label="実行直前の変数と式" columns={['変数・式', '値', '型']} rows={step.values} />
              )}
              <p>{explainStep(step)}</p>
              {moment(step) === 'index' && (
                <button onClick={() => move({ query, stop: 'response' })}>
                  この後のレスポンスを見る
                  <ChevronRight size={15} />
                </button>
              )}
            </>
          ) : (
            <>
              <h3>{query.role === 'host' ? '主催者' : '別の主催者'}に返ったレスポンス</h3>
              <pre className="incident-result">{response}</pre>
              {item.error && (
                <div className="incident-code">
                  <span>バックトレース（アプリのコードを抜粋）</span>
                  <pre>{item.error + '\n' + frames(item)}</pre>
                </div>
              )}
              <p>{conclusion(item)}</p>
              {item.error && (
                <button className="primary" onClick={() => move({ query, stop: 'index' })}>
                  例外が発生する直前の値を見る
                  <ChevronRight size={15} />
                </button>
              )}
            </>
          )}
        </div>
      </div>
      <div className="incident-bottom">
        <span>1番はキャンセル済み、4番は写真教室の予約です。2x は入力ミスの例です。</span>
        <button onClick={() => move(start)}>
          <RotateCcw size={14} />
          最初の状態に戻す
        </button>
      </div>
    </section>
  )
}

export function SmallLookup({ active }: { active: boolean }) {
  const runner = useRunner(active)
  const [code, setCode] = useState('"2"')
  const [keys, setKeys] = useState<'integer' | 'string'>('integer')
  function edit(value: string) {
    runner.finish()
    setCode(value)
  }
  const [numberType, keyType, value] = runner.result?.text?.split('\n') ?? []
  return (
    <div className="lookup-ruby">
      <h3>
        <Terminal size={18} />
        番号とキーの型を変えて実行する
      </h3>
      <Choice
        label="ハッシュのキー"
        value={keys}
        options={[
          { value: 'integer', label: '整数の2' },
          { value: 'string', label: '文字列の"2"' },
        ]}
        onChange={(key) => {
          runner.finish()
          setKeys(key)
        }}
      />
      <div className="lookup-lines">
        <code>{'index = { ' + (keys === 'integer' ? '2' : '"2"') + ' => "伊藤" }'}</code>
        <label>
          number ={' '}
          <input
            aria-label="Rubyで検索する予約番号"
            maxLength={8}
            spellCheck={false}
            value={code}
            onChange={(e) => edit(e.target.value)}
          />
        </label>
        <code>index.fetch(number)</code>
      </div>
      <div className="row">
        {['"2"', '2', '"3"'].map((value) => (
          <button key={value} onClick={() => edit(value)}>
            {value} を入れる
          </button>
        ))}
      </div>
      <Execute
        runner={runner}
        label="Rubyを実行"
        execute={() => runner.run({ lang: 'Ruby', exercise: 'fetch', keys, code })}
      />
      <div role="status">
        {runner.result?.error ||
          (!runner.result?.version && runner.result?.text) ||
          (value ? (
            <>
              <code>{value}</code>
              <p>
                検索した値は {numberType}、キーは {keyType} です。
                {value.startsWith('KeyError')
                  ? numberType === keyType
                    ? '型が同じでも、番号が違うので見つかりません。'
                    : code.replaceAll('"', '').trim() === '2'
                      ? '型が違うので見つかりません。どちらかの型を変えて、もう一度実行してみましょう。'
                      : '型も番号も違うので見つかりません。'
                  : '型も番号も一致したので、名前が返りました。'}
              </p>
            </>
          ) : runner.busy ? (
            'Rubyを実行しています。'
          ) : (
            'まずそのまま実行し、次に number の引用符を外して結果を比べてください。'
          ))}
      </div>
    </div>
  )
}
