import { useState } from 'react'
import { ArrowDown, ChevronDown, FileClock } from 'lucide-react'
import { CodeBlock } from '../components/code'
import { Choice } from '../components/controls'
import { Hint, Sample } from '../components/Lesson'
import records from '../../examples/records.json'

const definitions = records.save_definitions
const notes: Record<string, string> = {
  Suppressor: '保存を一時的に無効にする設定がないか調べる',
  Transactions: '一連の変更をまとめてコミットできるようにする',
  Validations: 'バリデーションを実行する',
  Persistence: '新しい行を追加するか、既存の行を更新する',
}

function TraceColumn({ blank, returning }: { blank: boolean; returning: boolean }) {
  const request = blank ? records.blank : records.success
  const { calls, returns } = request.trace
  return (
    <div>
      <h4>{blank ? '名前が空欄' : '青木 葵で送信'}</h4>
      <ol>
        {(returning ? returns.map((r) => r.owner) : calls).map((owner, i) => {
          const definition = definitions.find((d) => d.owner === owner)!
          const name = owner.split('::').at(-1)!
          return (
            <li key={owner} className={name === 'Validations' ? 'validation' : ''}>
              {i > 0 && <ArrowDown size={17} aria-hidden="true" />}
              <div>
                <code>{name}</code>
                <small>
                  {definition.file} の{definition.line}行目
                </small>
                {returning ? (
                  <span>
                    戻り値　<code>{String(returns[i].value)}</code>
                  </span>
                ) : (
                  <span>{notes[name]}</span>
                )}
              </div>
            </li>
          )
        })}
      </ol>
      <p className={blank ? 'bad' : 'good'}>
        {request.sql.some((q) => q.sql.startsWith('INSERT')) ? 'INSERT あり' : 'INSERT なし'}　HTTP{' '}
        {request.post}
      </p>
    </div>
  )
}

export function SaveTrace() {
  const [direction, change] = useState<'call' | 'return'>('call')
  const returning = direction === 'return'
  return (
    <>
      <h3>名前が空欄のときに保存を中止したメソッド</h3>
      <p>
        コントローラーで <code>reservation.save</code> を1回呼び出すと、Railsの中では役割の違う複数の{' '}
        <code>save</code> が順番に呼び出されます。ここではバリデーションを担当する <code>Validations</code>{' '}
        に注目しましょう。
      </p>
      <p>
        下の図は上のSQLと同じリクエストで呼び出された <code>Reservation</code> の <code>save</code>{' '}
        だけを抜き出した記録です。Rubyの <code>TracePoint</code>{' '}
        を使い、どのメソッドが呼び出され、どんな値を返したかを調べました。
      </p>
      <div className="trace-compare">
        <div className="bar">
          <span className="badge record">
            <FileClock size={14} />
            実行記録
          </span>
          <small>Rails {records.rails}</small>
        </div>
        <Choice
          label="並べる順番"
          options={[
            { value: 'call', label: '呼び出された順' },
            { value: 'return', label: '値を返した順' },
          ]}
          value={direction}
          onChange={change}
        />
        <div className="trace-columns" aria-live="polite">
          <TraceColumn blank={false} returning={returning} />
          <TraceColumn blank returning={returning} />
        </div>
      </div>
      <Hint>
        {returning
          ? '「名前が空欄」では Validations が最初に false を返し、その値が順番に呼び出し元へ返されます。最後にコントローラーが受け取る値も false です。'
          : '「名前が空欄」では Validations までで呼び出しが終わり、行を追加する Persistence は呼び出されていません。上で「空欄で送信」を選ぶと、SQLにも INSERT がないことを確認できます。'}
      </Hint>
      <h3>Railsのソースコードで該当する処理を探す</h3>
      <p>
        図にある <code>validations.rb</code> を開くと、<code>save</code> メソッドに次の1行があります。
        <code>?</code> の前が条件で、結果が <code>true</code> なら <code>:</code> の左側、<code>false</code>{' '}
        なら右側を実行します。
      </p>
      <CodeBlock
        lang="rb"
        title="ActiveRecord::Validations の save（抜粋）"
        code="perform_validations(options) ? super : false"
      />
      <p>
        バリデーションを通過すると、<code>super</code> で次の <code>save</code>{' '}
        を呼び出します。名前が空欄なら、ここで <code>false</code>{' '}
        を返します。2つの記録で呼び出しの数が違うのはこのためです。
      </p>
      <details>
        <summary>
          自分のアプリでメソッドの定義場所を調べる方法
          <ChevronDown size={16} />
        </summary>
        <p>
          同じメソッドでも、Railsのバージョンやアプリ側の変更によって定義場所が変わることがあります。第7章で使ったRailsコンソールを開発環境で起動し、次の式を実行すると、最初の定義の場所が分かります。
        </p>
        <CodeBlock
          title="最初の定義のファイルと行番号を調べる"
          lang="rb"
          code="Reservation.instance_method(:save).source_location"
        />
        <p>
          実行記録を取った環境では、<code>{definitions[0].file}</code> の{definitions[0].line}
          行目が最初に見つかりました。そこにバリデーションの処理がなければ、<code>super_method</code>{' '}
          で次の定義をたどれます。
        </p>
        <Sample
          path="save_trace.rb"
          region="discover"
          caption="上の図を作るのに使ったRubyのコード。定義がある間は while の中を繰り返し、見つけた定義を definitions に1件ずつ追加します。"
        />
        <p>
          <code>source_location</code> はファイル名と行番号の配列を返します。<code>file, line =</code> と書くと、先頭の値が <code>file</code>、次の値が <code>line</code> に代入されます。
        </p>
        <p>
          この方法で分かるのは呼び出し先の候補です。実際にその定義まで処理が進んだかを確認するには、入力を決めて実行し、そのときの記録と見比べます。
        </p>
      </details>
    </>
  )
}
