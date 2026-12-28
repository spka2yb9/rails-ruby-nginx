import { FileCheck, FileKey, FileSpreadsheet, ListChecks, RefreshCcw } from 'lucide-react'
import { Rows } from '../../components/Workshop'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import {
  arrivals,
  cases,
  describeReading,
  lineRows,
  missing,
  modes,
  pickCheck,
  pickDownloads,
  pickImport,
  pickReading,
  pickRetry,
  readingRows,
  report,
  retries,
  sheetNotes,
  sheets,
  sizeOf,
  urls,
  ways,
  type Arrival,
  type Case,
  type Line,
  type Mode,
  type Retry,
  type Sheet,
  type Url,
  type Way,
} from '../../labs/windows/roster'

const plain = 'email,name\nito@example.test,伊藤\naoki@example.test,青木 葵'
const quoted = plain.replace('伊藤', '"伊藤, 星の会"')

export interface ReadView {
  sheet: Sheet
  way: Way
}
export function ReadLab({ view, select }: { view: ReadView; select: (v: ReadView) => void }) {
  const { good, text } = describeReading(view.sheet, view.way)
  const failed = !!pickReading(view.sheet, view.way).error
  return (
    <Lab
      title="名簿のCSVを読み取る"
      icon={FileSpreadsheet}
      badge="実行記録"
      options={
        <>
          <Choice label="届いた名簿" options={sheets} value={view.sheet} onChange={(sheet) => select({ ...view, sheet })} />
          <Choice label="読み方" options={ways} value={view.way} onChange={(way) => select({ ...view, way })} />
        </>
      }
      tone={good ? 'good' : 'bad'}
      result={text}
    >
      <p>{sheetNotes[view.sheet]}</p>
      <pre className="file-text">{view.sheet === 'quoted' ? quoted : plain}</pre>
      <Rows
        label="読み取った結果"
        columns={['メールアドレス', '名前', '余分な列']}
        rows={readingRows(view.sheet, view.way)}
        empty={failed ? '例外が発生したので、読み取れた行はありません' : undefined}
      />
    </Lab>
  )
}

export function DownloadLab({ url, select }: { url: Url; select: (v: Url) => void }) {
  const seen = pickDownloads(url)
  const readers = seen.filter((d) => d.read).map((d) => d.name)
  return (
    <Lab
      title="名簿のファイルを開く"
      icon={FileKey}
      badge="実行記録"
      options={<Choice label="使うURL" options={urls} value={url} onChange={select} />}
      tone={url === 'standard' ? 'bad' : 'good'}
      result={
        readers.length === seen.length
          ? 'URLを知っていれば、ログインしていない人でも名簿を開けました。'
          : readers.length
            ? `名簿を開けたのは、${readers.join('、')}だけです。`
            : 'このURLでは、誰も名簿を開けません。'
      }
    >
      <Rows
        label="開く人ごとのレスポンス"
        columns={['開く人', 'ステータスコード', '名簿の中身']}
        rows={seen.map((d) => [d.name, String(d.status), d.read ? '読めた' : '読めない'])}
      />
    </Lab>
  )
}

export function CheckLab({ file, select }: { file: Arrival; select: (v: Arrival) => void }) {
  const c = pickCheck(file)
  const facts = [
    ['ブラウザが指定したContent-Type', c.declared],
    ['Active Storageが判定した種類', c.found],
    ['サイズ', sizeOf(c.bytes)],
  ]
  return (
    <Lab
      title="アップロードされたファイルをチェックする"
      icon={FileCheck}
      badge="実行記録"
      options={<Choice label="roster.csv という名前でアップロードするファイル" options={arrivals} value={file} onChange={select} />}
      tone={c.message ? 'bad' : 'good'}
      result={c.message ? `${c.status}　${c.message}` : `${c.status}　インポートの画面にリダイレクトしました。`}
    >
      <dl className="facts">
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>
              <code>{v}</code>
            </dd>
          </div>
        ))}
      </dl>
      <Rows
        label="処理が終わった後に残ったデータ"
        columns={['インポートのレコード', '保存したファイル', '読み取った行']}
        rows={[[c.imports + '件', c.files + '個', c.rows + '行']]}
      />
    </Lab>
  )
}

const Lines = ({ label, rows }: { label: string; rows: Line[] }) => (
  <Rows label={label} columns={['行', 'メールアドレス', '名前', '結果']} rows={lineRows(rows)} />
)

export interface ImportView {
  way: Mode
  scene: Case
}
export function ImportLab({ view, select }: { view: ImportView; select: (v: ImportView) => void }) {
  const { rows, booked } = pickImport(view.way, view.scene)
  return (
    <Lab
      title="名簿の5行を登録する"
      icon={ListChecks}
      badge="実行記録"
      options={
        <>
          <Choice label="トランザクションの範囲" options={modes} value={view.way} onChange={(way) => select({ ...view, way })} />
          <Choice label="名簿と空席" options={cases} value={view.scene} onChange={(scene) => select({ ...view, scene })} />
        </>
      }
      result={'主催者への報告　' + report(rows)}
    >
      <Lines label="行ごとの結果" rows={rows} />
      <p>
        写真教室（イベントID 8）の予約は{booked.length}件です。{booked.length > 0 && `（${booked.join('、')}）`}
      </p>
    </Lab>
  )
}

export interface AgainView {
  way: Mode
  file: Retry
}
export function AgainLab({ view, select }: { view: AgainView; select: (v: AgainView) => void }) {
  const { first, second } = pickRetry(view.way, view.file)
  const lacks = missing(second.booked)
  const resume = view.file === 'resume'
  return (
    <Lab
      title="もう一度インポートする"
      icon={RefreshCcw}
      badge="実行記録"
      options={
        <>
          <Choice label="トランザクションの範囲" options={modes} value={view.way} onChange={(way) => select({ ...view, way })} />
          <Choice label="2回目に行うこと" options={retries} value={view.file} onChange={(file) => select({ ...view, file })} />
        </>
      }
      tone={lacks.length ? 'bad' : 'good'}
      result={
        `${resume ? '再開した後' : '2回目の後'}の予約は${second.booked.length}件です。` +
        (!lacks.length ? '5人とも1件ずつ予約があります。' : second.booked.length ? `${lacks.join('、')}さんの予約がありません。` : '5人とも予約がありません。')
      }
    >
      <div className="again-pair">
        <section>
          <h3>{resume ? '2人分を処理したところで停止' : '1回目'}</h3>
          <Lines label="1回目の行ごとの結果" rows={first.rows} />
        </section>
        <section>
          <h3>{resume ? '同じインポートを再開' : '2回目'}</h3>
          <Lines label="2回目の行ごとの結果" rows={second.rows} />
        </section>
      </div>
    </Lab>
  )
}
