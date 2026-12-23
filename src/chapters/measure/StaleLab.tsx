import { DatabaseZap, Globe, History, KeyRound, ServerOff } from 'lucide-react'
import { Choice } from '../../components/controls'
import { Bars, Journey, Lab } from '../../components/Lab'
import { Rows } from '../../components/Workshop'
import {
  describeMoments,
  describeRace,
  describeRush,
  describeShared,
  describeVisits,
  happenings,
  jobRows,
  keyWays,
  limitRows,
  memoryRows,
  momentRows,
  outageRows,
  outages,
  pageWays,
  places,
  raceBeats,
  raceNames,
  raceWays,
  rushOf,
  rushWays,
  sharedOf,
  sharedPages,
  sharedRows,
  stateAt,
  useResults,
  uses,
  visitRows,
  type Happening,
  type KeyWay,
  type PageWay,
  type Place,
  type RaceWay,
  type RushWay,
  type SharedPage,
  type Use,
} from '../../labs/measure/stale'

export interface PageView {
  place: Place
  way: PageWay
  happening: Happening
  page: SharedPage
}
export function PageLab({ view, select }: { view: PageView; select: (v: PageView) => void }) {
  const alone = view.place === 'browser'
  const { ok, text } = alone ? describeVisits(view.way, view.happening) : describeShared(view.page)
  const shared = sharedOf(view.page)
  return (
    <Lab
      title={alone ? '募集ページを3回開く' : '2人の会員が続けて開く'}
      icon={Globe}
      badge="実行記録"
      options={
        <>
          <Choice label="レスポンスを保存する場所" options={places} value={view.place} onChange={(place) => select({ ...view, place })} />
          {alone ? (
            <>
              <Choice label="コントローラーの設定" options={pageWays} value={view.way} onChange={(way) => select({ ...view, way })} />
              <Choice label="最初に開いた後の予約" options={happenings} value={view.happening} onChange={(happening) => select({ ...view, happening })} />
            </>
          ) : (
            <Choice label="開くページ" options={sharedPages} value={view.page} onChange={(page) => select({ ...view, page })} />
          )}
        </>
      }
      result={text}
      tone={ok ? 'good' : 'bad'}
    >
      {alone ? (
        <Rows
          label="開いた時刻ごとの結果"
          columns={['時刻', 'リクエスト', 'レスポンス', 'Railsの処理', '画面の表示', '実際の残席数']}
          rows={visitRows(view.way, view.happening)}
        />
      ) : (
        <>
          <Rows
            label="Railsが返したヘッダー"
            columns={['Railsが返したヘッダー', '値']}
            rows={[
              ['Cache-Control', shared.control],
              ['Set-Cookie', shared.cookie ? 'あり' : 'なし'],
            ]}
          />
          <Rows label="会員ごとの結果" columns={['開いた人', 'Nginxの処理', '画面に表示された内容']} rows={sharedRows(view.page)} />
        </>
      )}
    </Lab>
  )
}

export function KeyLab({ way, select }: { way: KeyWay; select: (v: KeyWay) => void }) {
  const { ok, text } = describeMoments(way)
  return (
    <Lab
      title="残席数のキャッシュを使って表示する"
      icon={KeyRound}
      badge="実行記録"
      options={<Choice label="キャッシュの使い方" options={keyWays} value={way} onChange={select} />}
      result={text}
      tone={ok ? 'good' : 'bad'}
    >
      <Rows label="時刻ごとの表示" columns={['時刻', '操作', 'キャッシュ', '画面の表示', '実際の残席数']} rows={momentRows(way)} />
    </Lab>
  )
}

export function RaceLab({ way, select }: { way: RaceWay; select: (v: RaceWay) => void }) {
  const { ok, text } = describeRace(way)
  return (
    <Lab
      title="募集ページの表示と申し込みが重なった場合"
      icon={History}
      badge="実行記録"
      options={<Choice label="古い値を使わないための方法" options={raceWays} value={way} onChange={select} />}
      result={text}
      tone={ok ? 'good' : 'bad'}
    >
      <Journey id={way} names={raceNames} beats={raceBeats(way)} start="残りは1席です。キャッシュの有効期限が切れたところから始めます。">
        {(at) => {
          const { saved, left } = stateAt(way, at)
          return <Rows label="キャッシュと実際の残席数" columns={['キャッシュの値', 'コミット済みの予約から計算した残席数']} rows={[[saved, left]]} />
        }}
      </Journey>
    </Lab>
  )
}

export function RushLab({ way, select }: { way: RushWay; select: (v: RushWay) => void }) {
  return (
    <Lab
      title="有効期限が切れた直後の20件"
      icon={DatabaseZap}
      badge="実行記録"
      options={<Choice label="キャッシュの使い方" options={rushWays} value={way} onChange={select} />}
      result={describeRush(way)}
    >
      <figure className="ordered">
        <figcaption>
          同時に届いた20件のリクエスト
          <span>
            <small className="read hit">予約を数えた</small>
            <small className="read">キャッシュを使った</small>
          </span>
        </figcaption>
        <ol>
          {rushOf(way).map((r, i) => (
            <li key={i} className={'read' + (r.calculated ? ' hit' : '')}>
              <span>{i + 1}件目</span>
              <span>{r.shown}席</span>
              <span className="visually-hidden">{r.calculated ? '予約を数えた' : 'キャッシュを使った'}</span>
            </li>
          ))}
        </ol>
      </figure>
      <p className="assumption">実際の残席数は95です。1件目の計算が終わる前に、残りの19件が届くようにしました。</p>
    </Lab>
  )
}

export function OutageLab({ use, select }: { use: Use; select: (v: Use) => void }) {
  return (
    <Lab
      title="Redisの状態を変えて試す"
      icon={ServerOff}
      badge="実行記録"
      options={<Choice label="Redisを使う機能" options={uses} value={use} onChange={select} />}
      result={useResults[use]}
      tone={use === 'page' ? undefined : 'bad'}
    >
      {use === 'page' ? (
        <>
          <Bars label="募集ページを表示するまでの時間" unit="秒" rows={outages.map((o) => ({ label: o.name, parts: [{ name: '時間', value: o.seconds, tone: 2 }], note: o.seconds ? undefined : '0.1秒未満' }))} />
          <Rows label="Redisの状態ごとの募集ページ" columns={['Redisの状態', '表示', 'SQL', 'Railsに通知された例外']} rows={outageRows} />
        </>
      ) : use === 'limit' ? (
        <Rows label="1分間に送った8件のステータスコード" columns={['Redisの状態', '受け付けた（201）', '拒否した（429）']} rows={limitRows} />
      ) : use === 'job' ? (
        <Rows label="ジョブを追加した結果" columns={['Redisの状態', 'ジョブを追加した結果']} rows={jobRows} />
      ) : (
        <Rows
          label="メモリの上限まで値を保存した結果"
          columns={['maxmemory-policy', '残ったジョブ（追加したのは10件）', 'キャッシュの保存', '新しいジョブの追加']}
          rows={memoryRows}
        />
      )}
    </Lab>
  )
}
