import type { ReactNode } from 'react'
import { AlarmClock } from 'lucide-react'
import { CodeBlock, extractRegion } from '../../components/code'
import { Choice } from '../../components/controls'
import { Lab } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { jobCell, jobChanges, jobDays, jobResult, jobsData, jobWays, pickJob, type JobView } from '../../labs/schedule/jobs'
import { Mails } from './parts'
import mail from '../../../examples/scheduled_jobs/ways/mail.rb?raw'
import checked from '../../../examples/scheduled_jobs/ways/checked.rb?raw'
import './reminders.css'

export function JobsLab({ view, select }: { view: JobView; select: (v: JobView) => void }) {
  const { event, got, due } = pickJob(view)
  const { good, text } = jobResult(view)
  return (
    <Lab
      title="予約した後に変更があったとき、いつ届くか"
      icon={AlarmClock}
      badge="実行記録"
      options={
        <>
          <Choice label="リマインドの方法" options={jobWays} value={view.way} onChange={(way) => select({ ...view, way })} />
          <Choice label="8月10日に起きたこと" options={jobChanges} value={view.change} onChange={(change) => select({ ...view, change })} />
        </>
      }
      tone={good ? 'good' : 'bad'}
      result={text}
    >
      <Rows
        label="開催日と、伊藤さんにメールが届いた日"
        columns={['8月', ...jobDays.map((day) => `${day}日`)]}
        rows={[
          ['イベント', ...jobDays.map((day) => (day === event ? '開催' : day === 21 ? '変更前' : ''))],
          [
            '届いたメール',
            ...jobDays.map((day) => (got.includes(day) ? <Mails key={day} count={1} fair={day === due} /> : day === due ? <Mails key={day} count={0} fair /> : '')),
          ],
        ]}
      />
    </Lab>
  )
}

/** 第59章の最後の節。予約したときに、時刻を指定したジョブを入れておく。 */
export function ReminderJobs({ show, select }: { show: (label: string, action?: () => void) => ReactNode; select: (v: JobView) => void }) {
  const go = (label: string, way: JobView['way'], change: JobView['change']) => show(label, () => select({ way, change }))
  return (
    <>
      <h2>開催日を延ばしたのに、リマインドは元の日付の前日に届いた</h2>
      <p>
        リマインドを送る方法は定期実行だけではありません。予約を受け付けたときに、前日の19時に実行するジョブを入れておく方法もあります。この方法なら、毎日19時に対象の参加者を探すタスクは要りません。ステージング環境で試し、定期実行と比べました。
      </p>
      <h3>実行する時刻の指定</h3>
      <p>
        <code>deliver_later</code> には <code>wait_until</code> で実行する時刻を指定できます。予約を保存した後に、次の2行を実行します。
      </p>
      <CodeBlock title="予約を保存した後に実行するコード" lang="rb" code={extractRegion(mail, 'mail')} />
      <p>
        1行目で前日の19時を計算しています。<code>yesterday</code> は1日前の同じ時刻を、<code>change(hour: 19)</code>{' '}
        はその日の19時0分を返します。
      </p>
      <p>
        Sidekiqはこのジョブをキューに入れず、実行する時刻と一緒にRedisへ保存します。約{jobsData.poll}
        秒ごとに確認し、時刻を過ぎたジョブをキューに移します。リトライを待つジョブも同じ仕組みで次の時刻まで保存されています。どのジョブをいつ実行するかは、第55章で用意した管理画面の「予定」（英語の表示では「Scheduled」）で確認できます。
      </p>
      <p>
        19時にSidekiqが停止していても、ジョブはRedisに残っているので、起動した後に実行されます。予定の時刻を60秒以上過ぎると実行しないsidekiq-cronとは、この点が違います。
      </p>
      <p>
        「10分後」のように指定するときは <code>wait: 10.minutes</code> と書きます。自作のジョブでは、<code>ReminderJob.set(wait_until: remind_at).perform_later(reservation.id)</code>{' '}
        のように <code>set</code> に渡します。Sidekiqのクラスで書いたジョブなら、<code>perform_at(remind_at, reservation.id)</code> と{' '}
        <code>perform_in(10.minutes, reservation.id)</code> です。
      </p>
      <p>8月1日に予約し、10日に開催日などを変更してから、28日まで日時を進めました。</p>
      {go('開催日を28日に変更した場合を見る', 'mail', 'later')}
      <p>
        開催日を21日から28日に変えたのに、メールは20日の19時に届きました。前日の27日には何も届きません。イベントを変更しても、入れておいたジョブの時刻は変わらないからです。「予約をキャンセル」に切り替えると、キャンセルした人にも届きます。
      </p>
      <h3>実行するときの確認</h3>
      <p>
        第55章の確認メールと同じように、ジョブを実行するときに予約を読み込み、現在のステータスと開催日を確認することにしました。
      </p>
      <CodeBlock title="app/jobs/reminder_job.rb" lang="rb" code={extractRegion(checked, 'job')} />
      <p>
        予約を保存した後は、先ほどの2行の代わりに <code>ReminderJob.schedule(reservation)</code>{' '}
        を呼び出します。キャンセルされた予約と、すでに始まったイベントのメールは送信しません。開催日が延びていれば、新しい開催日の前日に実行するジョブを入れ直します。
      </p>
      {go('確認するジョブで、開催日を28日に変更する', 'checked', 'later')}
      <p>
        27日に届くようになりました。「開催日を14日に変更」に切り替えると、メールは届きません。ジョブが実行される20日には、イベントが終わっているからです。この場合にも対応するには、開催日を変更したときに参加者全員のジョブを入れ直す処理が要ります。
      </p>
      {go('Redisのデータが消えた場合を見る', 'checked', 'lost')}
      <p>
        Redisのデータが消えると、入れておいたジョブもすべてなくなります。どのジョブがあったかはほかに記録していないので、届かなかったことにも気づけません。
      </p>
      <h3>定期実行との比較</h3>
      <p>
        定期実行のジョブは19時になってからデータベースを検索し、対象の参加者を選びます。開催日を14日に早めた場合も、前日の13日に届きました。
      </p>
      {go('定期実行で、開催日を14日に変更する', 'scan', 'earlier')}
      <p>3つの方法を比べると、次のようになります。</p>
      <div className="scroll">
        <table className="sch-table" aria-label="方法ごとの、メールが届いた日">
          <thead>
            <tr>
              <th>8月10日に起きたこと</th>
              {jobWays.map((w) => (
                <th key={w.value}>{w.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {jobChanges.map((c) => (
              <tr key={c.value}>
                <td>{c.label}</td>
                {jobWays.map((w) => {
                  const { good, text } = jobCell({ way: w.value, change: c.value })
                  return (
                    <td key={w.value} className={good ? 'good' : 'bad'}>
                      {text}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        最後の行の定期実行は、データが消えた後にSidekiqを起動し直した結果です。sidekiq-cronの予定もRedisに保存されていますが、元の内容は <code>config/schedule.yml</code>{' '}
        に書いてあるので、起動し直すともう一度登録されます。起動し直すまでは実行されないため、「未実行の検知」の節で作ったURLで気づけるようにしておきます。
      </p>
      <p>
        時刻を指定したジョブを使うときは、デプロイにも注意が必要です。予約からイベントまで1か月以上空くこともあり、その間にジョブのクラス名や引数を変えると、変更前に入れたジョブが失敗します。変えるときは、変更前のジョブが残っている間、前のクラス名と引数でも実行できるようにしておきます。
      </p>
      <p>
        開催日の変更やRedisのデータの消失に対応する処理を増やすより、19時にデータベースを検索するほうが簡単です。予約サービスではリマインドを定期実行のまま残しました。
      </p>
      <p>
        参加者が「朝8時」のように送る時刻を選べる機能も、定期実行で作れます。送る時刻を予約の行に保存してインデックスを付け、1分ごとに、その時刻を過ぎてまだ送っていない行を探します。開催日や希望の時刻が変わったら、送る時刻も書き直します。
      </p>
      <p>
        時刻を指定したジョブが向いているのは、待つ時間が短く、その間に条件が変わりにくい処理です。たとえば、外部のサービスに依頼した処理が終わったかを、5分後に確認するときに使います。この場合も実行するときに現在の状態を確認します。抜けると困る処理なら、まだ終わっていない行を探す定期実行も加えます。
      </p>
      <Decision
        label="会議室の仮予約"
        hint="会議室の予約サービスでは、仮予約から30分以内に確定しなければ、ほかの人がその会議室を予約できるようにします。どちらの方法で実装しますか。"
        options={[
          [
            '仮予約の期限を保存し、期限が過ぎた仮予約を1分ごとに探して取り消す',
            '1回抜けても、次の実行で取り消せます。空きを調べるSQLにも「期限が過ぎていない」という条件を加えると、取り消すまでの最大1分間も空いている会議室として扱えます。',
            true,
          ],
          [
            '仮予約したときに、30分後に取り消すジョブを入れる',
            'ほぼ30分後に取り消せます。実行するときに、まだ確定していないことを確認します。Redisのデータが消えるか、ジョブが失敗し続けると、仮予約が残ったままになります。',
            false,
          ],
        ]}
      />
      <p>
        リマインドの対象は1日に多くても数百人です。次の章では主催者から依頼された10万件の予約をCSVのファイルに出力します。1つの処理で扱うデータが増えると、メモリの量や処理が終わるまでの時間も問題になります。
      </p>
    </>
  )
}
