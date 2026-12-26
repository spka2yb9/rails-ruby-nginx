import { useState } from 'react'
import { Play, Square, RotateCcw } from 'lucide-react'
import { useRunner } from '../labs/useRunner'
import { Hint } from './Lesson'

const select = 'SELECT id, event_id, name\nFROM reservations\nWHERE event_id = 7;'
export function Editor({ lang, names, active }: { lang: 'Ruby' | 'SQL'; names: string[]; active: boolean }) {
  const ruby = lang === 'Ruby'
  const init = ruby ? '!name.strip.empty?' : select
  const [code, setCode] = useState(init)
  const [name, setName] = useState('青木 葵')
  const { busy, result, setResult, run, finish } = useRunner(active)
  function execute() {
    run(ruby ? { lang: 'Ruby', code, name } : { lang: 'SQL', code, names: names.length ? names : ['青木 葵'] })
  }
  return (
    <>
      <h2>{ruby ? '名前が空白だけかどうかを判定する' : 'イベントIDで名簿を絞り込む'}</h2>
      {ruby ? (
        <>
          <p>
            前の節では、名前が空欄の予約はバリデーションで保存されませんでした。名前を受け付けてよいときに true
            を返すメソッド <code>accepted?</code> を実行し、空白だけの名前をどう判定するかを確認しましょう。
          </p>
          <p>
            <code>strip</code> は文字列の前後にある半角スペースなどを取り除きます。<code>empty?</code>{' '}
            は空文字列なら true を返し、先頭の <code>!</code> はその結果を反転します。
          </p>
          <label className="field">
            名前を変えて試す
            <input
              value={name}
              maxLength={40}
              disabled={busy}
              onChange={(e) => {
                setName(e.target.value)
                setResult(undefined)
              }}
            />
          </label>
        </>
      ) : (
        <p>
          主催者の名簿には1つのイベントの予約だけを表示します。<code>WHERE event_id = 7</code>{' '}
          を付けて、イベントIDが7の予約だけを取り出しましょう。実行するたびに、ブラウザ内のSQLiteに
          {names.length
            ? '実習の名簿のコピーを作成します。'
            : '練習用の予約（青木 葵、イベントID 7）を1件作成します。'}
          <code>7</code> を <code>8</code> に変えると、検索結果は何件になるでしょうか。
        </p>
      )}
      <div className="editor">
        <div className="bar">
          <span>{lang}　ブラウザで実行</span>
          <button
            onClick={() => {
              finish()
              setName('青木 葵')
              setCode(init)
            }}
          >
            <RotateCcw size={15} />
            元に戻す
          </button>
        </div>
        {ruby && <code>def accepted?(name)</code>}
        <textarea
          spellCheck={false}
          aria-label={lang + 'のコード'}
          disabled={busy}
          rows={ruby ? 1 : 5}
          maxLength={3000}
          value={code}
          onChange={(e) => {
            setCode(e.target.value)
            setResult(undefined)
          }}
        />
        {ruby && <code>end</code>}
        <div className="row">
          {busy ? (
            <button onClick={() => finish({ text: '実行を停止しました。' })}>
              <Square size={15} />
              停止
            </button>
          ) : (
            <button className="primary" onClick={execute}>
              <Play size={15} />
              {lang}を実行
            </button>
          )}
          <button
            disabled={busy}
            onClick={() => {
              setResult(undefined)
              setCode(
                ruby
                  ? 'name.strip.length >= 2'
                  : "INSERT INTO reservations (event_id, name)\nVALUES (8, '伊藤');\nSELECT * FROM reservations;",
              )
            }}
          >
            {ruby ? '2文字以上にする' : '別のイベントに1件追加する'}
          </button>
        </div>
      </div>
      <div role="status">
        {busy && '実行環境を準備しています…'}
        {result && (
          <div className="out">
            {result.error ? (
              <p className="bad">実行できませんでした。{result.error}</p>
            ) : (
              <>
                <p>
                  {result.version}　{result.text}
                </p>
                {result.tables?.length === 0 && <p>表示する行はありません。</p>}
                {result.tables?.map((table, i) => (
                  <div className="scroll" key={i}>
                    <table>
                      <thead>
                        <tr>
                          {table.columns.map((c, j) => (
                            <th key={j}>{c}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {table.values.map((row, j) => (
                          <tr key={j}>
                            {row.map((v, k) => (
                              <td key={k}>{v}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </>
            )}
          </div>
        )}
      </div>
      <Hint>
        {ruby
          ? '全角スペースだけの名前でも試してください。strip は全角スペースを取り除かないので、この条件式では空白だけの名前だと判定できません。Railsの presence バリデーションは、全角スペースだけの値も空欄として扱います。'
          : 'ここで実行したSQLは実習の名簿に反映されません。MySQLで2人が同時に申し込んだときの動作は、第40章の実行記録で確認できます。'}
      </Hint>
    </>
  )
}
