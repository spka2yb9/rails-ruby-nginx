import { CaseSensitive } from 'lucide-react'
import { CodeBlock } from '../../components/code'
import { Lab } from '../../components/Lab'
import { Choice } from '../../components/controls'
import { Rows } from '../../components/Workshop'
import {
  charsets,
  charsOf,
  collations,
  convertCode,
  convertRun,
  describeConvert,
  describeNote,
  noteError,
  type Charset,
  type Collation,
} from '../../labs/growth/charset'
import { swapWays, type SwapWay } from '../../labs/growth/tables'

const tasks = [
  { value: 'note', label: '備考を保存する' },
  { value: 'tags', label: 'タグのテーブルを変える' },
] as const

export interface CharsetView {
  task: (typeof tasks)[number]['value']
  charset: Charset
  text: string
  way: SwapWay
  collation: Collation
}
export function CharsetLab({ view, select }: { view: CharsetView; select: (v: CharsetView) => void }) {
  const { task, charset, text, way, collation } = view
  const [result, tone] = task === 'note' ? describeNote(text, charset) : describeConvert(way, collation)
  return (
    <Lab
      title="文字コードを変えて保存する"
      icon={CaseSensitive}
      badge={task === 'note' ? 'シミュレーション' : '実行記録'}
      options={
        <>
          <Choice label="試すこと" options={tasks} value={task} onChange={(next) => select({ ...view, task: next })} />
          {task === 'note' ? (
            <Choice label="テーブルの文字コード" options={charsets} value={charset} onChange={(next) => select({ ...view, charset: next })} />
          ) : (
            <>
              <Choice label="変更の方法" options={swapWays} value={way} onChange={(next) => select({ ...view, way: next })} />
              <Choice label="新しい照合順序" options={collations} value={collation} onChange={(next) => select({ ...view, collation: next })} />
            </>
          )}
        </>
      }
      tone={tone}
      result={result}
    >
      {task === 'note' ? <Note view={view} write={(next) => select({ ...view, text: next })} /> : <Tags way={way} collation={collation} />}
    </Lab>
  )
}

function Note({ view: { text, charset }, write }: { view: CharsetView; write: (text: string) => void }) {
  const error = noteError(text, charset)
  return (
    <>
      <label className="field">
        備考
        <input value={text} maxLength={16} onChange={(e) => write(e.target.value)} />
      </label>
      <ul className="char-bytes" aria-label="1文字ごとのバイト">
        {charsOf(text, charset).map(({ name, bytes, fits }, i) => (
          <li key={i} className={fits ? undefined : 'over'}>
            <b>{name}</b>
            <code>{bytes.join(' ')}</code>
            <small>{bytes.length}バイト</small>
          </li>
        ))}
      </ul>
      {error ? (
        <CodeBlock title="Railsのログ" lang="txt" code={'ActiveRecord::StatementInvalid\n  ' + error.replace(' for', '\n  for')} />
      ) : (
        <Rows label="保存した行" columns={['id', 'name', 'note']} rows={[['1', '森 美咲', text]]} />
      )}
    </>
  )
}

function Tags({ way, collation }: { way: SwapWay; collation: Collation }) {
  const { message, rows } = convertRun(way, collation)
  return (
    <div className="sql-rows convert">
      <CodeBlock title={way === 'direct' ? '実行したSQL' : '実行したコマンド'} lang={way === 'direct' ? 'sql' : 'sh'} code={convertCode(way, collation)} />
      <div className="stacked">
        <Rows label="tagsテーブル" columns={['id', '前の名前', '変えた後の名前']} rows={rows} />
        {message && <CodeBlock title={way === 'direct' ? 'エラー' : '最後に表示された行'} lang="txt" code={message} />}
      </div>
    </div>
  )
}
