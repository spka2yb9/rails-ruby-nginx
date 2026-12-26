import { ArrowLeftRight, Languages, ShieldAlert, Split, TicketX } from 'lucide-react'
import transfer from '../../../examples/outcomes/transfer.rb?raw'
import records from '../../../examples/outcomes/records.json'
import { Lab } from '../../components/Lab'
import { CodeBlock, extractRegion } from '../../components/code'
import { Choice } from '../../components/controls'
import { Rows } from '../../components/Workshop'
import { cleanups, describeTransfer, journal, outcomes, rescues, results, ways, type Way } from '../../labs/ruby/failures'
import type { Look } from '../../labs/ruby/look'
import { Calls, Contents, RubyLab, useScripts } from './RubyLab'

export const useOutcomes = () => useScripts(outcomes, 'false')
export const OutcomeLab = ({ lab }: { lab: ReturnType<typeof useOutcomes> }) => (
  <RubyLab
    title="申し込みの失敗を伝える"
    icon={TicketX}
    lab={lab}
    legend="失敗の伝え方"
    view={(look) => <Calls look={look} />}
  />
)

/** 例外の発生と受け取り、言語の変更を、起きた順に並べる。 */
function Journal({ look, code }: { look: Look; code: string }) {
  const rows = journal(look, code)
  if (!rows.length) return
  return (
    <div className="rb-journal">
      <h3>起きたこと</h3>
      <Rows label="起きたこと" columns={['行', '内容']} rows={rows} />
    </div>
  )
}
export const useRescues = () => useScripts(rescues, 'broad')
export const RescueLab = ({ lab }: { lab: ReturnType<typeof useRescues> }) => (
  <RubyLab
    title="発生した例外を受け取る"
    icon={ShieldAlert}
    lab={lab}
    view={(look) => <Journal look={look} code={lab.code} />}
  />
)
export const useCleanups = () => useScripts(cleanups, 'leak')
export const CleanupLab = ({ lab }: { lab: ReturnType<typeof useCleanups> }) => (
  <RubyLab
    title="英語の名簿を作った後、日本語に戻す"
    icon={Languages}
    lab={lab}
    view={(look) => <Journal look={look} code={lab.code} />}
  />
)

const regions: Record<Way, string> = {
  with_false: 'false',
  with_rollback: 'rollback',
  with_error: 'error',
  check_first: 'first',
}
/** 満席の写真教室へ振り替えたときの、4つの書き方の記録 */
export function TransferLab({ way, select }: { way: Way; select: (way: Way) => void }) {
  const { sql, value, table } = records.transfers[way]
  return (
    <Lab
      title="満席の写真教室へ予約を振り替える"
      icon={ArrowLeftRight}
      badge="実行記録"
      options={
        <Choice
          label="満席だったとき"
          value={way}
          onChange={select}
          options={(Object.keys(ways) as Way[]).map((value) => ({ value, label: ways[value] }))}
        />
      }
      result={describeTransfer(way)}
      tone={table === 'cancelled' ? 'bad' : 'good'}
    >
      <div className="journey rb-record">
        <div>
          <CodeBlock title="Railsのコード" lang="rb" code={extractRegion(transfer, regions[way])} />
        </div>
        <div className="journey-result">
          <h3>発行されたSQL</h3>
          <ol className="sent-steps">
            {sql.map((line, i) => (
              <li key={i} className={line === 'COMMIT' ? 'saved' : line === 'ROLLBACK' ? 'refused' : undefined}>
                <code>{line}</code>
              </li>
            ))}
          </ol>
          <Rows
            label="振り替えに失敗した後"
            columns={['元の予約', '呼び出し元が受け取ったもの']}
            rows={[[table, value]]}
          />
        </div>
      </div>
    </Lab>
  )
}

export const useResults = () => useScripts(results, 'booked')
export const ResultLab = ({ lab }: { lab: ReturnType<typeof useResults> }) => (
  <RubyLab
    title="申し込みの結果を分ける"
    icon={Split}
    lab={lab}
    legend="結果"
    view={(look) => <Contents look={look} />}
  />
)
