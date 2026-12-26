import { ArrowLeftRight, Hourglass, ListTree, Repeat, UsersRound } from 'lucide-react'
import { Rows } from '../components/Workshop'
import { Choice } from '../components/controls'
import { Console, Journey, Lab } from '../components/Lab'
import {
  countBeats,
  lockTable,
  moveBeats,
  pickCount,
  pickMove,
  pickRetry,
  retryPlaces,
  retrySteps,
  waitCommands,
  type CountWay,
  type MoveWay,
  type RetryPlace,
} from '../labs/deadlock'
import { gapBeats, gapWays, indexAt, type GapWay } from '../labs/gapLocks'

const Locks = ({ rows }: { rows: string[][] }) => (
  <Rows label="イベントの行のロック" columns={['コネクション', '保持しているロック', '待っている行']} rows={rows} />
)

export function MoveLab({ way, select }: { way: MoveWay; select: (v: MoveWay) => void }) {
  const given = way === 'given'
  return (
    <Lab
      title="2人が予約先を入れ替える"
      icon={ArrowLeftRight}
      badge="実行記録"
      options={
        <Choice
          label="イベントの行をロックする順番"
          options={[
            { value: 'given', label: '元のイベントから' },
            { value: 'sorted', label: 'IDの小さい順' },
          ]}
          value={way}
          onChange={select}
        />
      }
      tone={given ? 'bad' : 'good'}
      result={
        given
          ? '予約先を変更できたのは伊藤さんだけです。森さんの処理では例外が発生しました。'
          : '伊藤さんは写真教室へ、森さんは天体観測会へ予約先を変更できました。'
      }
    >
      <Journey
        id={way}
        names={['A　伊藤さん　イベント7から8へ', 'B　森さん　イベント8から7へ']}
        beats={moveBeats(way)}
        start="まだSQLを実行していません。伊藤さんは天体観測会（イベント7）、森さんは写真教室（イベント8）を予約しています。"
      >
        {(at) => <Locks rows={lockTable(pickMove(way).beats, at)} />}
      </Journey>
    </Lab>
  )
}

export function CountLab({ way, select }: { way: CountWay; select: (v: CountWay) => void }) {
  const after = way === 'after'
  return (
    <Lab
      title="2人が同じイベントに申し込む"
      icon={UsersRound}
      badge="実行記録"
      options={
        <Choice
          label="イベントの行をロックするタイミング"
          options={[
            { value: 'after', label: '予約を追加した後' },
            { value: 'first', label: '予約を追加する前' },
          ]}
          value={way}
          onChange={select}
        />
      }
      tone={after ? 'bad' : 'good'}
      result={
        after
          ? '予約できたのは青木さんだけです。空席は残っていますが、森さんの処理では例外が発生しました。'
          : '2人とも予約できました。森さんの処理は、青木さんの処理がコミットするのを待ってから進みました。'
      }
    >
      <Journey
        id={way}
        names={['A　青木さん', 'B　森さん']}
        beats={countBeats(way)}
        start="まだSQLを実行していません。天体観測会（イベント7）の定員は3人で、予約は1件です。"
      >
        {(at) => <Locks rows={lockTable(pickCount(way).beats, at)} />}
      </Journey>
    </Lab>
  )
}

export function GapLab({ way, select }: { way: GapWay; select: (v: GapWay) => void }) {
  const result = {
    missing: '予約できたのは青木さんだけです。別の会員として検索した森さんの処理では、例外が発生しました。',
    event: '2人とも予約できました。森さんの処理は、青木さんの処理がコミットするのを待ってから検索しました。',
    insert: '2人とも予約できました。どちらの処理も待っていません。',
  }[way]
  return (
    <Lab
      title="まだ予約のない写真教室に2人が申し込む"
      icon={ListTree}
      badge="実行記録"
      options={<Choice label="予約がないことの確かめ方" options={gapWays} value={way} onChange={select} />}
      tone={way === 'missing' ? 'bad' : 'good'}
      result={result}
    >
      <Journey
        id={way}
        names={['A　青木さん（会員2）', 'B　森さん（会員3）']}
        beats={gapBeats(way)}
        start="まだSQLを実行していません。写真教室（イベント8）の予約は0件です。"
      >
        {(at) => (
          <div className="index-order">
            <h3>予約のユニークインデックス</h3>
            <ol>
              {indexAt(way, at).map((e) => (
                <li key={e.kind + e.event + e.account} className={e.kind}>
                  <span>{e.account ? `イベント${e.event}、会員${e.account}` : 'この間に入る予約'}</span>
                  <small>{e.note}</small>
                </li>
              ))}
            </ol>
          </div>
        )}
      </Journey>
    </Lab>
  )
}

export const WaitLab = () => (
  <Lab title="ロックを保持しているコネクションを調べる" icon={Hourglass} badge="実行記録">
    <Console prompt="mysql>" commands={waitCommands} label="調査用のmysqlクライアント" />
  </Lab>
)

export function RetryLab({ place, select }: { place: RetryPlace; select: (v: RetryPlace) => void }) {
  const { log, rows } = pickRetry(place)
  const mails = log.filter((l) => l === 'mail').length
  const result = {
    inside: '青木さんの予約が2件とも予約中です。予約番号2のキャンセルはロールバックされ、新しい予約だけがコミットされました。',
    outside: '元の予約をキャンセルし、新しい予約を追加しました。通知メールは1通です。',
    mail: '予約は正しく更新されましたが、通知メールが2通届きました。',
    limit: '3回とも失敗したので、リトライを終了しました。予約は元のままで、通知メールも送信していません。',
  }[place]
  return (
    <Lab
      title="リトライする範囲を変える"
      icon={Repeat}
      badge="実行記録"
      options={<Choice label="リトライする範囲" options={retryPlaces} value={place} onChange={select} />}
      tone={place === 'inside' || place === 'mail' ? 'bad' : 'good'}
      result={result}
    >
      <ol className="sent-steps">
        {log.map((l, i) => (
          <li key={i} className={l === 'deadlock' ? 'refused' : l === 'mail' ? 'notice' : ''}>
            {retrySteps[l]}
          </li>
        ))}
      </ol>
      <Rows
        label="処理が終わった後"
        columns={['青木さんの予約', '通知メール']}
        rows={[[rows.join('、'), mails + '通']]}
      />
    </Lab>
  )
}
