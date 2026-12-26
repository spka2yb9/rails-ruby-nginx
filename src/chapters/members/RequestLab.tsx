import { UserRoundSearch } from 'lucide-react'
import { breakable } from '../../components/breakable'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import {
  fileOf,
  moments,
  placesOf,
  sources,
  summaryOf,
  views,
  ways,
  type Source,
  type View,
  type Way,
} from '../../labs/members/requests'
import './members.css'

export interface Request {
  view: View
  way: Way
  source: Source
}

/** 値の表。渡せない値と、残っている値の行に色を付ける。 */
function Values({ view, way, source }: Request) {
  const places = view === 'places'
  const rows = places
    ? placesOf(way).map(({ place, value, left, state }) => ({ cells: [place, value, state], fit: !left }))
    : fileOf(source).map(({ item, value, check, fit }) => ({ cells: [item, value, check], fit }))
  return (
    <div className="scroll">
      <table className="note-table note-requests" aria-label={places ? '名前とメールアドレスを探した場所' : '渡すデータに入った値'}>
        <thead>
          <tr>
            {(places ? ['場所', '見つかった値', '結果'] : ['項目', '入っている値', '渡す前の確認']).map((head) => (
              <th key={head}>{head}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ cells: [place, value, state], fit }) => (
            <tr key={place + value} className={fit ? undefined : 'readable'}>
              <td>{place}</td>
              <td>{breakable(value)}</td>
              <td>{state}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** 予約番号12を削除する前と後で、佐々木さんの名前とメールアドレスを探した記録。 */
export function PlaceLab({ way, select }: { way: Way; select: (v: Way) => void }) {
  return (
    <Lab
      title="佐々木さんの名前とメールアドレスを探す"
      icon={UserRoundSearch}
      badge="実行記録"
      options={<Choice label="探した時点" options={moments} value={way} onChange={select} />}
      tone={way === 'row' ? 'bad' : undefined}
      result={summaryOf('places', way, 'raw')}
    >
      <Values view="places" way={way} source="raw" />
    </Lab>
  )
}

/** 佐々木さんの情報を消した後に残った場所と、本人に渡すデータの記録。 */
export function RequestLab({ request, select }: { request: Request; select: (v: Request) => void }) {
  const { view, way, source } = request
  const places = view === 'places'
  return (
    <Lab
      title="渡すデータと、消した後に残る場所を調べる"
      icon={UserRoundSearch}
      badge="実行記録"
      options={
        <>
          <Choice label="見る記録" options={views} value={view} onChange={(v) => select({ ...request, view: v })} />
          {places ? (
            <Choice label="消し方" options={ways} value={way} onChange={(v) => select({ ...request, way: v })} />
          ) : (
            <Choice label="作り方" options={sources} value={source} onChange={(v) => select({ ...request, source: v })} />
          )}
        </>
      }
      tone={(places ? way === 'list' : source === 'chosen') ? undefined : 'bad'}
      result={summaryOf(view, way, source)}
    >
      <Values {...request} />
    </Lab>
  )
}
