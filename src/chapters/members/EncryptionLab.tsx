import { DatabaseBackup, FileLock2 } from 'lucide-react'
import { breakable } from '../../components/breakable'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import {
  codes,
  readNotes,
  savings,
  searchesOf,
  sightsOf,
  stages,
  summaryOf,
  type Code,
  type Saving,
  type Stage,
} from '../../labs/members/encryption'
import './members.css'

const results: Record<Saving, string> = {
  plain: 'DB、バックアップ、SQLのログのどこからでも、森さんのメモを読めました。',
  encrypted: 'DB、バックアップ、SQLのログに残ったのは暗号文です。メモの内容では検索できません。',
  deterministic: '同じメモが同じ暗号文になり、完全に一致するメモを検索できました。',
}

/** 同じ3件の申し込みを、メモの保存方法を変えて受け付けた記録。 */
export function NoteLab({ saving, select }: { saving: Saving; select: (v: Saving) => void }) {
  return (
    <Lab
      title="予約番号3のメモが、誰にどう見えるか"
      icon={FileLock2}
      badge="実行記録"
      options={<Choice label="メモの保存方法" options={savings} value={saving} onChange={select} />}
      tone={saving === 'plain' ? 'bad' : undefined}
      result={results[saving]}
    >
      <div className="scroll">
        <table className="note-table" aria-label="メモを見る人と、見えた値">
          <thead>
            <tr>
              <th>見る人</th>
              <th>見る方法</th>
              <th>見えた値</th>
              <th>内容</th>
            </tr>
          </thead>
          <tbody>
            {sightsOf(saving).map(({ who, how, value, readable, needed }) => (
              <tr key={how} className={readable && !needed ? 'readable' : undefined}>
                <td>{who}</td>
                <td>{how}</td>
                <td>
                  <code>{value}</code>
                </td>
                <td>{readable ? '読める' : '読めない'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <table className="note-table note-searches" aria-label="メモの検索">
          <thead>
            <tr>
              <th>検索</th>
              <th>結果</th>
            </tr>
          </thead>
          <tbody>
            {searchesOf(saving).map(([code, found]) => (
              <tr key={code}>
                <td>
                  <code>{code}</code>
                </td>
                <td>{found}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Lab>
  )
}

export interface MigrationView {
  code: Code
  stage: Stage
}

/** 平文と暗号文が混ざったテーブルを、3通りのコードで読んだ記録。 */
export function MigrationLab({ view, select }: { view: MigrationView; select: (v: MigrationView) => void }) {
  const { code, stage } = view
  const rows = readNotes(code, stage)
  return (
    <Lab
      title="保存してあるメモを画面に表示する"
      icon={DatabaseBackup}
      badge="実行記録"
      options={
        <>
          <Choice label="動かすコード" options={codes} value={code} onChange={(v) => select({ ...view, code: v })} />
          <Choice label="テーブルのメモ" options={stages} value={stage} onChange={(v) => select({ ...view, stage: v })} />
        </>
      }
      tone={rows.some(({ outcome }) => outcome !== 'text') ? 'bad' : 'good'}
      result={summaryOf(code, stage)}
    >
      <div className="scroll">
        <table className="note-table note-migration" aria-label="予約ごとに表示された値">
          <thead>
            <tr>
              <th>予約番号</th>
              <th>テーブルの値</th>
              <th>画面に表示された値</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ id, raw, shown, outcome }) => (
              <tr key={id} className={outcome === 'text' ? undefined : 'broken'}>
                <td>{id}</td>
                <td>
                  <code>{raw}</code>
                </td>
                <td>
                  <code>{outcome === 'error' ? breakable('例外 ' + shown) : shown}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Lab>
  )
}
