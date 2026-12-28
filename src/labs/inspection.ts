import data from '../../examples/release_records.json'
import { commands, rollback } from './deploy'
import { checkRelease, eventResponse, getEvent } from './release'

export const trials = ['A', 'B', 'C'] as const
export type Trial = (typeof trials)[number]
export type Phase =
  | 'version'
  | 'ready'
  | 'saved'
  | 'read'
  | 'restore'
  | 'decide'
  | 'stop'
  | 'revert'
  | 'boot'
  | 'verify'
  | 'complete'
export interface Inspection {
  trial: Trial
  phase: Phase
  feedback?: string
}
type Choice = { label: string } & ({ next: Phase } | { reason: string })
interface Card {
  title: string
  log: string
  diagnostic?: string
  prompt: string
  choices: Choice[]
}

export const startInspection = (trial: Trial): Inspection => ({ trial, phase: 'version' })
export function inspect(s: Inspection) {
  const error = s.trial === 'C'
  const stale = s.trial === 'B' && s.phase === 'version'
  const rolled = error && ['boot', 'verify', 'complete'].includes(s.phase)
  const stopped = s.phase === 'revert' || s.phase === 'boot'
  const saved = !['version', 'ready'].includes(s.phase)
  const initialResponse = stale ? data.stale : error ? data.missing : data.second
  const running = stopped ? '停止中' : rolled ? data.back.version : initialResponse.version
  const target = rolled ? data.back.version : data.second.version
  const receipt = rolled && s.phase === 'complete' ? data.recovered : error ? data.failed : data.receipt
  const lastRead = !saved || s.phase === 'saved' ? undefined : receipt.status.split(' ')[1]
  const reservations =
    rolled && s.phase === 'complete' ? data.recoveredRows : saved ? data.saved : data.original
  return { error, stale, stopped, saved, rolled, initialResponse, running, target, lastRead, reservations }
}

export function decide(s: Inspection, choice: Choice): Inspection {
  return 'next' in choice ? { trial: s.trial, phase: choice.next } : { ...s, feedback: choice.reason }
}

const readPath = 'GET ' + data.save.location
const samePost = {
  label: '申し込みをもう一度送信する',
  reason:
    '同じ人の予約が重複するおそれがあります。先に、Location にある予約番号の画面を開き、保存された結果を確認してください。',
}
const start = 'sudo systemctl start puma.service'
const prior = data.restored.map(([id, event]) => '予約 ' + id + '　イベント ' + event).join('\n')
const summary = {
  healthy:
    'v2の募集ページと予約の完了画面を確認しました。予約は1件増え、予約番号2の完了画面を開けました。デプロイ前のバックアップも別のデータベースで読み込めました。次の動作確認に進めます。',
  recovered:
    'v2では予約を保存した後に、完了画面が500になりました。受付を停止してv1に戻し、予約番号2の完了画面を開けることを確認しました。停止前の予約は2件とも残っています。環境変数の設定と再発を防ぐテストを確認してから、もう一度デプロイします。',
}
export function evidence(s: Inspection): Card {
  const { error, stale, initialResponse } = inspect(s)
  switch (s.phase) {
    case 'version':
    case 'ready':
      return {
        title: 'リンク先とレスポンスのバージョンを比べる',
        log:
          (s.phase === 'ready' ? commands.systemd + '\n\n' : '') +
          checkRelease +
          '\nv2\n\n' +
          getEvent +
          '\n' +
          eventResponse(initialResponse),
        prompt:
          s.phase === 'ready'
            ? 'Pumaを再起動し、イベント7の募集ページをもう一度開きました。リンク先とレスポンスがどちらもv2かを確認してください。'
            : '動作確認の対象はv2です。募集ページは200を返しました。予約の動作確認に進めますか。',
        choices: [
          stale
            ? {
                label: '予約を1件申し込む',
                reason:
                  'レスポンスの X-Events-Release は v1 です。このまま進めると、旧バージョンで予約を試すことになります。',
              }
            : { label: '予約を1件申し込む', next: 'saved' },
          stale
            ? { label: 'Pumaを再起動する', next: 'ready' }
            : {
                label: 'Pumaを再起動する',
                reason:
                  'レスポンスはすでにv2から返っています。ここで再起動すると、動作確認中の接続が切れます。次は予約を試してください。',
              },
        ],
      }
    case 'saved':
      return {
        title: '申し込みのレスポンスを確認する',
        log: 'POST /events/7/reservations\n' + data.save.status + '\nLocation: ' + data.save.location,
        diagnostic: data.save.log + '\ncurl　' + data.save.ms + ' ms',
        prompt:
          '申し込みを送信すると303が返り、予約が1件増えました。参加者が完了画面を開けるかを、どのように確認しますか。',
        choices: [{ label: '予約番号2の完了画面を開く', next: 'read' }, samePost],
      }
    case 'read': {
      const reply = error ? data.failed : data.receipt
      return {
        title: '完了画面の結果をログと照合する',
        log: [readPath, reply.status, ...(error ? [] : [data.receipt.body])].join('\n'),
        diagnostic: [
          reply.log,
          ...(error ? ['[failed] ' + data.detail] : []),
          'curl　' + reply.ms + ' ms',
          'RSpec　' + (error ? data.rejected : data.passed),
        ].join('\n'),
        prompt: error
          ? '予約番号2の行は残っています。完了画面の見出しを作る途中でエラーが発生しました。デプロイ前のバックアップには、どの予約が入っているでしょうか。'
          : '予約番号2の完了画面を開けました。続いて、デプロイ前に作成したバックアップから、どの予約まで復元できるかを調べます。',
        choices: [
          { label: '復元先を選ぶ', next: 'restore' },
          {
            ...samePost,
            reason: '予約番号2はすでに保存されています。もう一度送信すると、同じ人の予約が重複するおそれがあります。',
          },
        ],
      }
    }
    case 'restore':
      return {
        title: 'バックアップを作成した時点を確認して復元先を選ぶ',
        log:
          'バックアップ　v2のデプロイ前　予約 ' +
          data.original.length +
          '件\n\nweb01     events_staging　使用中　予約 ' +
          data.saved.length +
          '件\nrestore01 events_restore　復元用の空のDB',
        prompt:
          'バックアップを読み込めるかを試します。現在の予約を残すには、どちらに復元すればよいでしょうか。',
        choices: [
          {
            label: 'events_staging に復元',
            reason:
              '動作確認に使っているデータベースです。ここに古い内容を読み込むと、バックアップの後に増えた予約番号2を失うおそれがあります。復元は実行していません。',
          },
          { label: 'events_restore に復元', next: 'decide' },
        ],
      }
    case 'decide':
      return {
        title: '確認結果から次の対応を決める',
        log:
          'events_restore　' +
          data.restoredEvent +
          '\n' +
          prior +
          '\n\nevents_staging　予約 1、2\n' +
          readPath +
          '　' +
          (error ? '500' : '200') +
          '\nRSpec　' +
          (error ? data.rejected : data.passed),
        prompt:
          'テーブルの構造は変更していないので、v1でも予約番号2を読み込めます。完了画面と復元の結果をチームで確認し、次の対応を選んでください。',
        choices: [
          error
            ? {
                label: 'v2の動作確認を続ける',
                reason:
                  '予約は保存されましたが、完了画面が500です。参加者が申し込みを再送するおそれがあるので、受付を停止します。',
              }
            : { label: 'v2の動作確認を続ける', next: 'complete' },
          {
            label: 'データベースをデプロイ前に戻す',
            reason:
              '復元したデータベースには予約番号2がありません。' +
              (error
                ? 'データベースは変えずに、アプリだけを戻せるかを先に確認してください。'
                : 'v2で予約を保存でき、完了画面も開けたので、戻す必要はありません。'),
          },
          error
            ? { label: 'v1にロールバックする', next: 'stop' }
            : {
                label: 'v1にロールバックする',
                reason:
                  'v2で予約を保存でき、完了画面も開けました。復元先の予約が1件なのは、予約番号2を保存する前のバックアップだからです。',
              },
        ],
      }
    case 'stop':
      return {
        title: 'ロールバックの前に受付を停止する',
        log:
          'ロールバック先　v1　releases/' +
          data.firstDir +
          '\n現在のリンク先　v2　releases/' +
          data.secondDir +
          '\n予約　　　　　　2件　テーブルの変更なし',
        prompt:
          '動作確認の担当者に一時停止を伝え、処理中の申し込みがないことを確認しました。v2を動かしているPumaを停止します。',
        choices: [{ label: 'Pumaを停止する', next: 'revert' }],
      }
    case 'revert':
      return {
        title: 'Pumaを停止したままアプリを戻す',
        log: 'sudo systemctl stop puma.service\n\nPuma　停止中\ncurrent → v2',
        prompt:
          'Pumaは停止しました。ローカルでCapistranoを実行し、current のリンク先をv1に戻します。データベースの復元は行いません。',
        choices: [{ label: 'deploy:rollback を実行', next: 'boot' }],
      }
    case 'boot':
      return {
        title: 'current はv1に戻ったが、Pumaはまだ停止中',
        log: rollback + '\n' + checkRelease + '\nv1\n\n' + getEvent + '\n' + data.pending.status,
        prompt:
          '戻ったのは current のリンク先だけです。申し込みの受付を再開するために、web01 でPumaを起動します。',
        choices: [{ label: 'v1のPumaを起動する', next: 'verify' }],
      }
    case 'verify':
      return {
        title: '復旧を確認するリクエストを選ぶ',
        log: start + '\n\n' + getEvent + '\n' + eventResponse(data.back),
        prompt: '募集ページはv1から200が返っています。先ほど500になった画面も確認してください。',
        choices: [{ label: '予約番号2の完了画面をもう一度開く', next: 'complete' }, samePost],
      }
    case 'complete':
      return {
        title: 'チームへの報告例',
        log: readPath + '\n' + eventResponse(error ? data.recovered : data.receipt),
        diagnostic: error ? data.recovered.log : data.receipt.log,
        prompt: error ? summary.recovered : summary.healthy,
        choices: [],
      }
  }
}
