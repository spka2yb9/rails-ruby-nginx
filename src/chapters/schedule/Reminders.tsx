import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { checks, cronData, noticeRows, reminderData, scheduleRows, type Scene } from '../../labs/schedule/reminders'
import type { JobView } from '../../labs/schedule/jobs'
import { MailView } from '../notices/parts'
import { JobsLab, ReminderJobs } from './ReminderJobs'
import {
  CronLab,
  MissedLab,
  PlanLab,
  RerunLab,
  ServersLab,
  TaskLab,
  type CronView,
  type PlanView,
  type RerunView,
  type ServersView,
  type TaskView,
} from './RemindersLab'
import schedule from '../../../examples/recurring/config/schedule.yml?raw'
import health from '../../../examples/reminders/app/app/controllers/health_controller.rb?raw'
import job from '../../../examples/reminders/app/app/jobs/prepare_reminders_job.rb?raw'
import delivery from '../../../examples/reminders/app/app/models/delivery_service.rb?raw'
import reminder from '../../../examples/reminders/app/app/models/event_reminder.rb?raw'
import message from '../../../examples/reminders/app/app/models/outbound_message.rb?raw'
import taskRun from '../../../examples/reminders/app/app/models/task_run.rb?raw'
import notifying from '../../../examples/reminders/app/bin/cron?raw'
import finished from '../../../examples/reminders/app/lib/tasks/reminders.rake?raw'
import tables from '../../../examples/reminders/boot.rb?raw'
import script from '../../../examples/reminders/ways/cron?raw'
import dated from '../../../examples/reminders/ways/dated.rake?raw'
import direct from '../../../examples/reminders/ways/direct.rake?raw'
import first from '../../../examples/reminders/ways/first.rake?raw'
import guarded from '../../../examples/reminders/ways/guarded.rake?raw'

/** 記録したSQLを、読みやすい位置で改行する。 */
const insert = reminderData.sql[0]
  .replaceAll('`', '')
  .replace(' (reservation_id', '\n  (reservation_id')
  .replace(' VALUES (', '\nVALUES\n  (')
  .replaceAll('), (', '),\n  (')
  .replace(' AS outbound', '\nAS outbound')
  .replace(' ON DUPLICATE', '\nON DUPLICATE')
  .replace('UPDATE reservation_id', 'UPDATE\n  reservation_id')

export function Reminders({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [task, setTask] = useState<TaskView>({ writing: 'written', order: 'plain' })
  const [cron, setCron] = useState<CronView>({ place: 'cron_runs', command: 'as_is' })
  const [servers, setServers] = useState<ServersView>({ way: 'direct', count: '2' })
  const [rerun, setRerun] = useState<RerunView>({ way: 'direct', rerun: 'evening' })
  const [scene, setScene] = useState<Scene>('error')
  const [plan, setPlan] = useState<PlanView>({ engine: 'sidekiq-cron', plan: 'once', stop: 'running' })
  const [jobs, setJobs] = useState<JobView>({ way: 'mail', change: 'later' })
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <TaskLab view={task} select={setTask} />
        ) : tab === 1 ? (
          <CronLab view={cron} select={setCron} />
        ) : tab === 2 ? (
          <ServersLab view={servers} select={setServers} />
        ) : tab === 3 ? (
          <RerunLab view={rerun} select={setRerun} />
        ) : tab === 4 ? (
          <MissedLab scene={scene} select={setScene} />
        ) : tab === 5 ? (
          <PlanLab view={plan} select={setPlan} />
        ) : (
          <JobsLab view={jobs} select={setJobs} />
        )}
      </Panel>
      <Reading id="59" tab={tab}>
        <>
          <h2>決めた時刻に動かす処理をコマンドとして作る</h2>
          <p>
            主催者から「イベントの前日に、参加者へ日時を知らせるメールを送ってほしい」と依頼されました。予約の申し込みと変更は前日の18時に締め切ります。その1時間後の19時に、翌日のイベントを予約している全員へリマインドメールを送ることにしました。
          </p>
          <p>
            確認メールの送信は参加者の申し込みをきっかけに始まります。リマインドメールにはきっかけになる画面の操作がありません。そこで、メールを準備する処理をコマンドとして作り、サーバーに毎日19時に実行させます。多くのデータをまとめて処理することをバッチ処理と呼び、このように決めた時刻に実行するものが多くあります。この節ではコマンドを作り、次の節で時刻を設定します。
          </p>
          <h3>Rakeタスクの書き方</h3>
          <p>
            Railsではターミナルから実行する処理をRakeタスクとして書きます。RakeはRubyで書いた処理に名前を付け、コマンドから実行するツールです。テーブルを作るときに使った <code>bin/rails db:migrate</code>{' '}
            もRailsに用意されているRakeタスクです。自分で作るタスクは拡張子が <code>.rake</code> のファイルに書き、<code>lib/tasks</code> に置きます。
          </p>
          <CodeBlock title="lib/tasks/reminders.rake" lang="rb" code={extractRegion(first, 'task')} />
          <p>
            <code>task prepare:</code> の行で <code>prepare</code> という名前のタスクを定義し、<code>do</code> から <code>end</code> までに処理を書きます。
            <code>namespace :reminders</code> の中に書いたので、コマンドでは <code>reminders:prepare</code> と指定します。<code>Date.tomorrow</code>{' '}
            は翌日の日付を返すRailsのメソッドです。
          </p>
          <p>
            対象の予約を探して保存する処理は <code>EventReminder</code>{' '}
            というクラスに書きました。タスクに残すのは日付の指定と結果の表示だけです。こうしておくと、RSpecやRailsコンソールからも同じ処理を呼び出せます。
          </p>
          <CodeBlock title="app/models/event_reminder.rb" lang="rb" code={extractRegion(reminder, 'reminder') + '\nend'} />
          <p>
            <code>joins(:event)</code> でイベントのテーブルを結合し、イベントの開始日時を条件に使います。<code>date.all_day</code>{' '}
            はその日の0時から24時の直前までの範囲です。<code>confirmed</code>{' '}
            で予約中の人だけに絞ったので、キャンセルした人や、支払いが終わっていない仮予約の人は対象になりません。
          </p>
          <p>
            <code>prepare</code> はまだメールを送信しません。第56章で作った <code>outbound_messages</code> に、種類が <code>reminder</code>{' '}
            の行を保存するだけです。保存した行のメールは、同じ章の <code>DispatchMessagesJob</code>{' '}
            が1分ごとに探して送信します。このジョブを1分ごとに実行する設定は、「実行方法の選び方」の節で書きます。
          </p>
          <p>
            <code>insert_all</code>{' '}
            はハッシュの配列を1回のINSERTでまとめて保存するメソッドで、バリデーションとコールバックは実行しません。翌日にイベントがない日は空の配列を渡すので、1行も保存されません。Rails 7.0までは空の配列を渡すと <code>ArgumentError</code>{' '}
            が発生します。そのアプリでは、<code>rows</code> が空なら <code>insert_all</code> を実行しないようにします。
          </p>
          {show('作ったタスクを実行した結果を見る', () => setTask({ writing: 'written', order: 'plain' }))}
          <p>
            「2027-08-21 対象3人」と表示されました。実習ではサーバーの日時を2027年8月20日19時に固定しています。翌日の天体観測会を予約している伊藤さん、青木さん、森さんの3人が対象です。実習のコードにある <code>[:date]</code> と <code>args</code>{' '}
            は、次に説明する日付の引数です。
          </p>
          <h3>引数で日付を渡す</h3>
          <p>ステージング環境で別の日のイベントも試せるように、日付を引数で受け取ります。</p>
          <CodeBlock title="lib/tasks/reminders.rake" lang="rb" code={extractRegion(dated, 'task')} />
          <p>
            <code>[:date]</code> が引数の名前です。値はブロックの <code>args</code> から <code>args.date</code>{' '}
            で取り出します。1つ目の引数にはタスク自身が渡されますが、使わないので名前の先頭に <code>_</code>{' '}
            を付けました。引数は文字列で渡されるため、<code>Date.iso8601</code> で <code>2027-08-22</code> の形の文字列を日付に変換します。省略したときの <code>args.date</code> は <code>nil</code> なので、翌日を使います。
          </p>
          {show('8月22日を指定して実行する', () => setTask({ writing: 'written', order: 'dated' }))}
          <p>
            引数はタスク名の直後に角かっこで書きます。タスク名と引数を引用符で囲むのは、zshなどのシェルが角かっこをファイル名の検索に使う記号と解釈し、エラーにするためです。
          </p>
          <h3>descと:environmentの役割</h3>
          <p>
            <code>desc</code> に書いた説明はタスクの一覧に表示されます。
          </p>
          {show('タスクの一覧を表示する', () => setTask({ writing: 'written', order: 'list' }))}
          <p>
            <code>-T</code> はタスクの一覧を表示するオプションです。続けて <code>reminders</code>{' '}
            と書くと、この文字を名前に含むタスクだけを表示します。「descを消す」に切り替えると、一覧には何も表示されません。実行はできますが、後から担当になった人はタスクがあることに気づけません。
          </p>
          {show(':environmentを消したタスクを実行する', () => setTask({ writing: 'without_environment', order: 'plain' }))}
          <p>
            <code>uninitialized constant EventReminder</code>{' '}
            というエラーになりました。コマンドを実行しただけではRailsアプリは起動していないからです。<code>:environment</code>{' '}
            はモデルなどを使えるようにRailsアプリを起動するタスクです。<code>{'prepare: :environment'}</code> や <code>{'[:date] => :environment'}</code>{' '}
            と書くと、先に <code>:environment</code> を実行し、続けて <code>prepare</code> を実行します。モデルを使うタスクには必ず書きます。
          </p>
          <h3>終了ステータスで失敗を伝える</h3>
          <p>
            人がタスクを実行するなら、画面のエラーを読んで失敗に気づけます。決めた時刻に実行するプログラムは画面を読まないので、第20章で扱った終了ステータスで成功か失敗かを判断します。
          </p>
          {show('存在しない日付を指定して実行する', () => setTask({ writing: 'written', order: 'wrong' }))}
          <p>
            8月32日は日付に変換できないので、例外が発生してタスクが止まりました。このように例外で止まると、終了ステータスは1になります。次に、エラーを読みやすくするつもりで例外を <code>rescue</code> したコードを試します。
          </p>
          {show('例外をrescueするタスクに、存在しない日付を指定する', () => setTask({ writing: 'rescued', order: 'wrong' }))}
          <p>
            「失敗しました」と表示されたのに、終了ステータスは0です。0は成功を表すので、実行したプログラムには失敗が伝わりません。例外を処理した後に失敗として終わらせるには、<code>raise</code>{' '}
            で例外をもう一度発生させるか、<code>{'abort("メッセージ")'}</code> で終了します。<code>abort</code>{' '}
            はメッセージを標準エラー出力に表示し、終了ステータス1で終わるメソッドです。
          </p>
          <Decision
            label="店舗ごとの在庫の集計"
            hint="書店のチェーンで、20店舗の在庫を集計するRakeタスクを毎晩実行しています。1店舗のデータに誤りがあると例外で止まり、残りの店舗が集計されません。店舗ごとに例外を rescue して、続きを処理することにしました。タスクの最後をどのように書きますか。"
            options={[
              [
                '集計できなかった店舗の名前を puts で表示する',
                '残りの店舗は集計できますが、終了ステータスは0です。夜中の画面を見ている人はいないので、同じ店舗が毎晩失敗していても、しばらく誰も気づきません。',
                false,
              ],
              [
                '集計できなかった店舗があれば、その名前を付けて abort で終了する',
                '残りの店舗の集計を終えたうえで、失敗したことも伝わります。店舗の名前と例外の内容をメッセージに入れておくと、翌朝に調べる人がすぐに原因を探せます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>ターミナルでは成功したのに、19時には保存されていなかった</h2>
          <p>
            作ったタスクを、まずステージング環境の <code>web01</code>{' '}
            で毎日19時に実行します。Linuxには決めた時刻にコマンドを実行するcronというプログラムがあります。cronは1分ごとに予定を調べ、時刻が一致したコマンドを実行します。この予定を書いたファイルがcrontabです。
            <code>deploy</code> ユーザーで <code>crontab -e</code> を実行すると、エディターで編集できます。次の1行を追加しました。
          </p>
          <CodeBlock title="deployユーザーのcrontab" lang="txt" code={'0 19 * * * ' + cronData.commands.as_is} />
          <p>
            先頭の5つは左から順に、分、時、日、月、曜日を表します。<code>*</code>{' '}
            はどの値でもよいという意味なので、この行は毎日19時0分に一致します。その後ろが実行するコマンドです。ほかの書き方と、実行される日時の例を示します。
          </p>
          <div className="sch-crontab">
            <Rows label="crontabの書き方の例" columns={['書き方', '意味', '8月20日12時から見て、次に実行する2回']} rows={scheduleRows} />
          </div>
          <p>
            曜日は0が日曜日で、1が月曜日です。登録した予定は <code>crontab -l</code> で確認できます。
          </p>
          <h3>開始だけを記録するログ</h3>
          <p>
            翌日に <code>outbound_messages</code> を調べると、リマインドの行が1つもありませんでした。cronのログを表示します。
          </p>
          <Shell title="web01のcronのログ" lang="txt" code={'$ journalctl -u cron --since yesterday\n' + cronData.log.join('\n')} />
          <p>
            1行目の <code>CMD</code>{' '}
            に、登録したコマンドが出ています。成功したように見えますが、これはコマンドを始めたときの記録です。標準の設定では、どのように終わったかはログに残りません。
          </p>
          <p>
            2行目はコマンドの出力を捨てたことを表します。cronはコマンドの出力を、crontabを作ったユーザーへメールで送信します。<code>web01</code>{' '}
            にはメールを配送するプログラム（MTA）がないので、エラーの内容がどこにも残りませんでした。
          </p>
          {show('cronで実行したときの出力を見る', () => setCron({ place: 'cron_runs', command: 'as_is' }))}
          <p>
            実習では出力をファイルに保存して確認しました。<code>bin/rails: not found</code>{' '}
            というエラーです。「担当者のターミナル」に切り替えると、同じコマンドが成功します。違うのはコマンドを始めるときの環境です。
          </p>
          <h3>作業ディレクトリ、PATH、環境変数</h3>
          <p>
            cronはユーザーのホームディレクトリでコマンドを始めます。<code>bin/rails</code> は相対パスなので <code>/home/deploy</code>{' '}
            の中を探し、見つかりませんでした。そこで、先にアプリのディレクトリへ移動します。
          </p>
          {show('cdを追加して、cronで実行する', () => setCron({ place: 'cron_runs', command: 'cd' }))}
          <p>
            <code>&amp;&amp;</code> は、左のコマンドが成功したときだけ右のコマンドを実行する書き方です。<code>bin/rails</code> は見つかりましたが、次は <code>ruby</code>{' '}
            が見つかりません。シェルは環境変数 <code>PATH</code>{' '}
            に書かれたディレクトリから順にコマンドを探します。担当者のターミナルでは、ログインしたときに読み込まれる設定ファイルが、Ruby 3.4.8のある <code>/opt/ruby/bin</code>{' '}
            をこの変数に加えています。cronはこの設定ファイルを読み込みません。
          </p>
          {show('PATHも指定して、cronで実行する', () => setCron({ place: 'cron_runs', command: 'path' }))}
          <p>
            Rubyは起動しましたが、<code>key not found: "DB_NAME"</code>{' '}
            というエラーになりました。第21章で調べた、環境変数がないときのエラーです。<code>RAILS_ENV</code> と <code>DB_PASSWORD</code> も渡されていません。
          </p>
          <h3>環境を準備するスクリプト</h3>
          <p>
            3つの指定をcrontabの1行に並べると長くなり、タスクを増やすたびに同じ内容を書くことになります。そこで、環境を準備してからタスクを実行するシェルスクリプトをリポジトリに追加します。シェルスクリプトはターミナルで入力するコマンドを実行する順に書いたファイルです。
          </p>
          <CodeBlock title="bin/cron" lang="sh" code={script.trim()} />
          <p>
            1行目の <code>#!/bin/sh</code>{' '}
            は、このファイルをシェルで実行するという指定です。作成したファイルには <code>chmod +x bin/cron</code>{' '}
            で、第20章で調べた実行の権限を付けます。<code>||</code>{' '}
            は、左のコマンドが失敗したときだけ右のコマンドを実行します。アプリのディレクトリへ移動できなければ、終了ステータス1でスクリプトを終えます。<code>PATH=/opt/ruby/bin:$PATH</code>{' '}
            は今の <code>PATH</code> の先頭にRubyのディレクトリを加える行です。
          </p>
          <p>
            <code>.</code> は、指定したファイルに書かれたコマンドを今のシェルで実行します。<code>/etc/events/staging.env</code>{' '}
            は第23章でPumaのサービスに環境変数を渡したファイルで、<code>RAILS_ENV=staging</code> のような行が並んでいます。先に <code>set -a</code>{' '}
            を書いておくと、ここで設定した値が環境変数として <code>bin/rails</code>{' '}
            に渡されます。このファイルを読めるのは管理者だけだったので、<code>deploy</code> グループにも読み取りを許可してもらいました。
          </p>
          <p>
            シェルは、値に含まれる <code>$</code> や <code>&amp;</code>、空白なども解釈します。パスワードにこれらの記号があると、値が変わるか、エラーになります。値をシングルクォートで囲んでおけば、systemdとシェルのどちらで読み込んでも同じ値になります。
          </p>
          <p>
            <code>"$@"</code> はスクリプトに渡した引数に置き換わります。最後の <code>{'>> log/cron.log 2>&1'}</code>{' '}
            は、標準出力と標準エラー出力の両方を <code>log/cron.log</code>{' '}
            の末尾に追加する指定です。これで、失敗したときのエラーも残ります。crontabにはこのスクリプトを絶対パスで書きます。
          </p>
          <CodeBlock title="deployユーザーのcrontab" lang="txt" code={'0 19 * * * ' + cronData.commands.script} />
          {show('bin/cronを、cronで実行する', () => setCron({ place: 'cron_runs', command: 'script' }))}
          <p>
            cronでも3行が保存されました。<code>current</code>{' '}
            は最新のリリースを指すリンクなので、デプロイした後は次の実行から新しいコードが使われます。
          </p>
          <h3>19時を待たずに試す方法</h3>
          <p>
            cronに近い環境はターミナルでも作れます。<code>env -i</code> は今の環境変数を引き継がずにコマンドを実行します。
          </p>
          <Shell
            title="crontabに登録する前に、web01で実行する"
            code={`env -i HOME=$HOME PATH=/usr/bin:/bin \\\n  sh -c 'cd; ${cronData.commands.script}'\necho $?`}
          />
          <p>
            <code>sh -c</code> は後ろの文字列をコマンドとして実行する指定です。<code>HOME</code> と <code>PATH</code> だけを渡し、<code>cd</code>{' '}
            でホームディレクトリに移動してからスクリプトを実行します。実習の4つのコマンドをこの方法で試したところ、終了ステータスはどれもcronと同じでした。crontabに登録する前に1回実行し、終了ステータスと保存された行を確認してください。
          </p>
          <h3>サーバーのタイムゾーン</h3>
          <p>
            cronが時刻の判断に使うのは、Railsの <code>config.time_zone</code> ではなくサーバーのタイムゾーンです。UTCで動くサーバーに <code>0 19 * * *</code>{' '}
            と登録すると、日本時間の翌朝4時に実行されます。サーバーのタイムゾーンは <code>timedatectl</code>{' '}
            で確認できます。UTCのままで日本時間の19時に実行するなら、<code>0 10 * * *</code> と書き、日本時間をコメントに残します。
          </p>
          <p>
            海外の夏時間がある地域では、時計を1時間進める日と戻す日があります。進める日には存在しない時刻が、戻す日には2回ある時刻ができます。Ubuntuのcronは存在しない時刻の予定を直後に実行しますが、AWSの定期実行サービスのように実行しないものもあります。夏時間のある地域の時刻で予定を書くときは、使うツールの資料で動作を確認します。
          </p>
          <h3>土日と祝日を除く予定</h3>
          <p>
            曜日に <code>1-5</code>{' '}
            と書けば、月曜日から金曜日にだけ実行されます。cronに祝日の指定はなく、山の日の8月11日が水曜日なら、その日にも実行されます。祝日を除くときはタスクの最初で営業日かどうかを調べ、休みの日なら何もせずに終わります。
          </p>
          <CodeBlock
            title="土日と祝日を除く判定"
            lang="rb"
            code={`def business_day?(date)\n  date.on_weekday? && !HolidayJp.holiday?(date)\nend`}
          />
          <p>
            <code>on_weekday?</code> は月曜日から金曜日までなら <code>true</code> を返すRailsのメソッドです。<code>HolidayJp</code>{' '}
            は日本の祝日の一覧が入ったholiday_jpというgemで使えるようになります。翌年の春分の日と秋分の日は毎年2月に公表され、2021年の海の日のように、法律の改正で日付が変わることもあります。gemの更新を続け、年末年始や会社の休みは自分たちで日付を登録します。
          </p>
          <div className="sch-crontab">
            <Decision
              label="週ごとの売り上げの集計"
              hint="通販サイトのサーバーはUTCで動いています。毎週月曜日の朝9時（日本時間）に、先週の売り上げを担当者へメールで送ります。crontabにはどのように書きますか。"
              options={[
                [
                  '0 0 * * 1',
                  'UTCの月曜日0時は日本時間の月曜日9時です。後から8時に変えるときは、UTCでは日曜日の23時になるので、曜日も0に変えます。間違えやすいので、日本時間をコメントに書いておきます。',
                  true,
                ],
                [
                  '0 9 * * 1',
                  'UTCの9時は日本時間の18時です。月曜日の夕方に届くので、朝の会議では使えません。',
                  false,
                ],
              ]}
            />
          </div>
        </>
        <>
          <h2>2台のサーバーで実行すると、同じリマインドが2通届いた</h2>
          <p>
            本番環境では同じアプリを <code>app01</code> と <code>app02</code>{' '}
            の2台で動かす予定です。1台が故障しても予約を受け付けられるようにするためで、この構成は第61章で詳しく扱います。同じ手順で設定したので、crontabも2台に同じものがあります。本番で使う前に、2台で同時に実行した場合を試しました。
          </p>
          <p>前の節までのコードと比べるために、まず、タスクの中でメールを送信するコードを使います。</p>
          <CodeBlock title="lib/tasks/reminders.rake（タスクの中で送信する）" lang="rb" code={extractRegion(direct, 'task')} />
          {show('このタスクを2台で同時に実行する', () => setServers({ way: 'direct', count: '2' }))}
          <p>
            「最初から」を押し、「次へ」で順に進めてください。2台とも同じ3人を対象にして、それぞれがメールを送信しました。cronはサーバーごとに動くプログラムなので、もう1台が同じ予定を実行していることは分かりません。
          </p>
          <h3>実行するサーバーを1台に決める</h3>
          <p>
            <code>app02</code> のcrontabからこの行を消し、<code>app01</code> だけで実行します。
          </p>
          {show('app01だけにcrontabを置いて実行する', () => setServers({ way: 'direct', count: '1' }))}
          <p>
            3人に届いたメールは1通ずつになりました。ただし、タスクが2回実行される場面はほかにもあります。担当者が動作を確認するために手で実行することもあれば、サーバーを入れ替えている間に、古いサーバーと新しいサーバーの両方にcrontabが残ることもあります。実行する場所を決めたうえで、2回実行されても1人に1通しか届かないようにします。
          </p>
          <h3>1つの予約に1行だけ保存する</h3>
          <p>
            前の節までのタスクは、メールを送信する代わりに <code>outbound_messages</code> へ行を保存していました。このコードも2台で実行します。
          </p>
          {show('送信予定を保存するタスクを2台で実行する', () => setServers({ way: 'saved', count: '2' }))}
          <p>
            実習の <code>job01</code> はSidekiqを動かすサーバーです。1分ごとに <code>DispatchMessagesJob</code>{' '}
            を実行し、保存された行のメールを送信します。
          </p>
          <p>
            2台で実行しても、3人に1通ずつ届きました。<code>outbound_messages</code> の予約番号と種類の組には、ユニークインデックスがあります。<code>insert_all</code>{' '}
            はユニークインデックスの値が重複する行を追加せず、例外も発生させません。Railsが発行したSQLは次のとおりです。
          </p>
          <CodeBlock title="insert_all が発行したSQL" lang="sql" code={insert} />
          <p>
            最後の <code>ON DUPLICATE KEY UPDATE</code> は重複する行があったときの処理です。<code>reservation_id</code>{' '}
            を同じ値に更新するだけなので、すでにある行は変わりません。送信済みの行が <code>pending</code> に戻ることもありません。重複したら例外を発生させたいときは、<code>insert_all!</code> を使います。
          </p>
          <Hint>
            <code>insert_all</code> は <code>created_at</code> と <code>updated_at</code> にMySQLの現在時刻（<code>CURRENT_TIMESTAMP(6)</code>
            ）を保存します。MySQLへの接続のタイムゾーンを日本時間に変えて試すと、<code>updated_at</code> が9時間先の時刻になり、第57章の <code>due?</code> は <code>false</code>{' '}
            を返しました。リマインドの送信が9時間遅れることになります。<code>SELECT @@session.time_zone, NOW()</code>{' '}
            で確認し、日本時間が表示されたら、<code>insert_all</code> に渡すハッシュに <code>Time.current</code>{' '}
            の値を入れて時刻を指定します。2つのカラムを自動で保存するのはRails 7.0からなので、6.1までのアプリでも同じように指定します。
          </Hint>
          <h3>種類に合わせてメールを選ぶ</h3>
          <p>
            第57章の <code>DeliveryService</code> は確認メールだけを送信していました。行の <code>kind</code> でメールを選ぶように変更します。
          </p>
          <CodeBlock
            title="app/models/delivery_service.rb（一部）"
            lang="rb"
            code={extractRegion(delivery, 'mails') + '\n\n' + extractRegion(delivery, 'post')}
          />
          <p>
            <code>MAILS</code> には種類ごとに、メールを作る処理を第29章のラムダで登録しました。<code>fetch</code>{' '}
            はハッシュにないキーを渡すと例外を発生させます。新しい種類の行を保存したのにメールを登録し忘れていれば、送信しようとしたときに気づけます。伊藤さんには次のメールが届きました。
          </p>
          <MailView
            letter={{ from: '天体観測会の受付 <booking@events.example.com>', to: [reminderData.mail.to], subject: reminderData.mail.subject, body: reminderData.mail.text }}
          />
          <p>
            件名には「明日」と書かず、日時を入れました。送信が夜中を過ぎても、内容が間違いになりません。
          </p>
          <p>
            サーバーを1台に決めると、同じ処理を2回せずに済みます。それでも2回実行されたときに、1人に2通送るのを防ぐのはユニークインデックスです。定期実行のタスクをレビューするときは、2回実行されたら何が起きるかを最初に確認してください。
          </p>
          <h3>同時に動くタスクを1つにするロック</h3>
          <p>
            集計の結果をファイルに書き出すタスクのように、テーブルに行を追加しない処理もあります。2台で同時に動くと困るときは、MySQLの <code>GET_LOCK</code>{' '}
            を使えます。テーブルの行ではなく、自分で決めた名前に対して取得するロックで、アドバイザリロックとも呼びます。
          </p>
          <CodeBlock
            title="lib/tasks/totals.rake"
            lang="rb"
            code={`task monthly_totals: :environment do\n  sql = "SELECT GET_LOCK(CONCAT(DATABASE(), '.monthly_totals'), 0)"\n  next unless ActiveRecord::Base.connection.select_value(sql) == 1\n\n  # ここに集計の処理を書く\nend`}
          />
          <p>
            <code>GET_LOCK</code>{' '}
            の1つ目の引数はロックに付ける名前、2つ目は待つ秒数です。名前は同じMySQLサーバーのすべてのデータベースで共通です。ステージング環境と本番環境が同じサーバーを使っていても互いに止めないように、接続中のデータベース名を返す{' '}
            <code>DATABASE()</code> を名前に含めました。<code>select_value</code>{' '}
            はSQLの結果の値を1つ返すメソッドで、ロックを取得できれば1になります。ほかの接続が同じ名前のロックを持っていれば0なので、
            <code>next</code> でタスクのブロックを終え、そのサーバーでは何もしません。ロックは <code>RELEASE_LOCK</code>{' '}
            を実行するか、接続が切れると解放されます。タスクが強制終了されても、残り続けることはありません。Railsの <code>db:migrate</code>{' '}
            も、2つ同時に実行されないようにこのロックを使っています。
          </p>
          <p>
            防げるのは、同時に動くことだけです。1台目が終わってロックを解放した後に2台目が始めると、2台目もロックを取得して実行します。同じ日の2回目を防ぐには、ユニークインデックスか、次の節で見る実行の記録が必要です。
          </p>
          <Decision
            label="毎月のポイント"
            hint="スポーツクラブで、毎月1日に全会員へ10ポイントを加えます。今のタスクは update_all でポイントを10増やすだけです。2回実行されても10ポイントしか増えないようにするには、どのように修正しますか。"
            options={[
              [
                'ポイントを増やした月をタスクの最後に記録し、記録があれば何もしない',
                '1回目が最後まで終わっていれば、2回目は何もしません。2台が同時に始めた場合は、どちらも記録がないと判断するので、20ポイント増えます。',
                false,
              ],
              [
                '会員IDと月の組を1行として保存し、行を追加できた会員だけに加える',
                '同時に実行しても、同じ会員の同じ月の行は1つしか追加できません。行の追加とポイントの更新は、1つのトランザクションにまとめます。会員から問い合わせがあったときに、いつ加えたかも確認できます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>途中で止まったタスクをもう一度実行してよいか</h2>
          <p>
            メモリ不足やサーバーの再起動で、タスクが途中で強制終了されることもあります。残りの人にも送るために、同じコマンドをもう一度実行してよいでしょうか。タスクの中で送信するコードを、2人に送信したところで強制終了し、10分後に再実行しました。
          </p>
          {show('10分後に、同じコマンドで再実行する', () => setRerun({ way: 'direct', rerun: 'evening' }))}
          <p>
            伊藤さんと青木さんには2通、森さんには1通届きました。どこまで送信したかを記録していないので、2回目も最初の人から始まります。
          </p>
          <h3>実行した日付だけを記録した場合</h3>
          <p>
            同じ日付では1回しか実行しないように、タスクの名前と対象の日付を保存する <code>task_runs</code> テーブルを追加しました。
          </p>
          <CodeBlock title="lib/tasks/reminders.rake（実行した日付を記録する）" lang="rb" code={extractRegion(guarded, 'task')} />
          <p>
            <code>next</code> はブロックの処理をその行で終えます。同じ日付の行があれば「実行済み」と表示し、何も送信しません。
          </p>
          {show('実行した日付を記録するタスクを、10分後に再実行する', () => setRerun({ way: 'guarded', rerun: 'evening' }))}
          <p>
            2通届いた人はいませんが、森さんには届かないままになりました。記録したのはタスクを始めたことで、3人に送信し終えたことではないからです。記録する行を最後に移すと、途中で止まった日は行が残らず、最初のコードと同じように2通届きます。送信は1人ずつ進むのに、記録は1日に1行しかありません。どこまで終わったかを知るには、1人ずつ記録します。
          </p>
          {show('1人1行で保存するタスクを、10分後に再実行する', () => setRerun({ way: 'saved', rerun: 'evening' }))}
          <p>
            このコードでは行を保存する直前に強制終了しました。再実行すると3行が保存され、3人に1通ずつ届いています。行を保存した直後に強制終了した場合も、再実行した結果は1通ずつでした。すでにある行は追加されず、残りの送信は <code>DispatchMessagesJob</code>{' '}
            が続けるからです。
          </p>
          <h3>翌朝に再実行した場合</h3>
          <p>止まったことに気づいたのが翌朝の8時だった場合も試します。</p>
          {show('翌朝に、同じコマンドで再実行する', () => setRerun({ way: 'saved', rerun: 'morning' }))}
          <p>
            天体観測会の3人には届かず、8月22日の太陽の観察会を予約している岡田さんに届きました。8月21日に実行すると、<code>Date.tomorrow</code>{' '}
            は8月22日を返すからです。
          </p>
          {show('翌朝に、日付を指定して再実行する', () => setRerun({ way: 'saved', rerun: 'dated' }))}
          <p>
            Rakeタスクの節で追加した引数に <code>2027-08-21</code>{' '}
            を渡すと、3人に1通ずつ届きました。実行した日時から対象を決めるタスクには、対象の日付を渡せる引数も用意しておきます。
          </p>
          <h3>送信する直前の確認</h3>
          <p>
            遅れて再実行すると、行を保存したときと状況が変わっていることもあります。第57章の <code>due?</code>{' '}
            はイベントの開始前かどうかを確認していました。予約がキャンセルされていないことと、宛先への送信を止めていないことも条件に加えます。
          </p>
          <CodeBlock title="app/models/outbound_message.rb（一部）" lang="rb" code={extractRegion(message, 'due')} />
          <p>
            行を保存した後に青木さんの予約をキャンセルすると、メールが届いたのは伊藤さんと森さんだけでした。イベントが始まった後の8月21日19時30分に、この日付を指定して実行した場合は、行は保存されますが、メールは送信されません。
          </p>
          <p>
            キャンセルの受付を知らせるメールのように、キャンセルした予約に送る種類を追加するときは、ステータスの条件を種類ごとに分けてください。このままでは、行が{' '}
            <code>pending</code> のまま残り、エラーも発生しません。
          </p>
          <p>
            送信を止めた宛先は、第54章では <code>before_deliver</code> に書いた処理で確認していました。この処理が実行されるのは <code>deliver_now</code>{' '}
            などで送信するときです。<code>DeliveryService</code> は配信サービスのAPIを直接呼び出すので、<code>before_deliver</code>{' '}
            は実行されません。送信の方法を変えたときは、元の方法に任せていた確認が残っているかも調べます。
          </p>
          <h3>再実行の手順</h3>
          <p>途中で止まったタスクを見つけたときは、次の順に進めます。</p>
          <ol>
            <li>
              <code>log/cron.log</code> と <code>outbound_messages</code> を読み、どこまで終わったかを調べる
            </li>
            <li>もう一度実行したときに重複しないかを、コードとユニークインデックスで確認する</li>
            <li>対象の日付を決め、今から実行しても間に合うかを依頼した人に確認する</li>
            <li>日付を指定して実行し、終了ステータスと件数を確認する</li>
          </ol>
          <p>
            2で重複すると分かったタスクはそのまま実行せず、終わっていない人だけを選ぶ条件を加えてから実行します。
          </p>
          <Decision
            label="会議室の案内"
            hint="会議室の予約サービスでは毎朝8時に、その日に会議室を使う人へ案内のメールを送ります。今日は8時の実行が途中で止まっていて、気づいたのは15時でした。どのように再実行しますか。"
            options={[
              [
                '今日の日付を指定し、朝と同じ条件で実行する',
                '午前中に会議を終えた人にも「本日のご予約」という案内が届きます。もう1件予約があると誤解する人も出てきます。',
                false,
              ],
              [
                'まだ始まっていない予約だけを対象にして実行する',
                'これから会議室を使う人には間に合います。届かなかった人数と原因は、会議室を管理している部署に別に伝えます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>タスクが動かなかった日に、エラーは1件も届かなかった</h2>
          <p>
            2台のサーバーで試していた期間に、cronを動かしている <code>app01</code>{' '}
            を設定の変更のために18時50分から1時間停止しました。画面は <code>app02</code>{' '}
            が表示し続けたので、誰も困っていないと考えていました。ところが翌日、リマインドの行が1つもないことに後輩が気づきました。失敗したときの通知を設定してあったのに、何も届いていません。
          </p>
          <h3>失敗したときの通知</h3>
          <p>
            通知は <code>bin/cron</code> の最後で送信しています。
          </p>
          <CodeBlock title="bin/cron（最後の部分）" lang="sh" code={extractRegion(notifying, 'notify')} />
          <p>
            <code>$?</code> は直前に実行したコマンドの終了ステータスです。<code>[ $status -ne 0 ]</code> は、0と等しくないかを調べる書き方です。失敗していれば、担当者のチャットにメッセージを送る自作のスクリプト <code>bin/notify</code>{' '}
            を実行します。<code>$*</code> には渡した引数が入ります。最後の <code>exit $status</code> で、<code>bin/cron</code>{' '}
            もタスクと同じ終了ステータスで終わります。
          </p>
          {show('例外で終了した場合を見る', () => setScene('error'))}
          <p>
            データベースのパスワードを間違えて設定すると、タスクは終了ステータス1で終わり、19時に通知が届きました。では、<code>app01</code> が停止していた場合はどうでしょうか。
          </p>
          {show('起動しなかった場合を見る', () => setScene('absent'))}
          <p>
            通知は届きません。通知を送信するのも <code>bin/cron</code>{' '}
            なので、<code>app01</code> が停止していると、失敗を伝えるプログラムも動かないからです。「途中でサーバーが停止」に切り替えても同じ結果になります。
          </p>
          <h3>最後に成功した時刻の確認</h3>
          <p>
            そこで、タスクが成功したことを記録し、予定の時刻を過ぎても記録が増えなければ、別のサーバーから見つけられるようにします。記録には前の節の <code>task_runs</code> テーブルを使います。
          </p>
          <CodeBlock title="db/migrate/20270618000000_create_task_runs.rb（テーブル定義の部分）" lang="rb" code={extractRegion(tables, 'runs')} />
          <CodeBlock title="lib/tasks/reminders.rake" lang="rb" code={extractRegion(finished, 'task')} />
          <CodeBlock title="app/models/task_run.rb" lang="rb" code={extractRegion(taskRun, 'model')} />
          <p>
            行を追加するのは <code>EventReminder.prepare</code> が終わった後だけです。<code>LIMITS</code>{' '}
            には、前回の成功から何時間までなら正常かを書きます。毎日1回のタスクなので、24時間に15分の余裕を加えました。<code>late</code>{' '}
            はこの時間を過ぎたタスクの名前を返します。一度も成功していないタスクも含みます。
          </p>
          <p>
            確認する処理を <code>app01</code> のcronに追加すると、サーバーが停止したときに一緒に止まります。そこで、予約サービスに確認用のURLとして <code>/health/tasks</code> を追加し、外部の監視サービスから1分ごとに開いてもらいます。<code>app01</code>{' '}
            が停止していても、<code>app02</code> がレスポンスを返します。
          </p>
          <CodeBlock title="app/controllers/health_controller.rb" lang="rb" code={extractRegion(health, 'health')} />
          <p>
            問題があれば503を返し、監視サービスが担当者に通知します。<code>missing</code>{' '}
            は後で説明する件数の照合です。このURLは外部から開けるので、参加者の情報は返しません。また、サーバーが正常かを調べるためのURLとは分けておきます。タスクが遅れただけで503を返すと、予約を受け付けているサーバーまで異常だと判断されるからです。
          </p>
          {show('途中でサーバーが停止した場合を見る', () => setScene('halted'))}
          <p>
            監視サービスは19時16分に気づきました。前日の成功が19時0分だったので、24時間15分を過ぎてから最初の確認です。「起動しなかった」に切り替えても、同じ時刻に気づきます。
          </p>
          <h3>対象が0人でも成功になる場合</h3>
          <p>次に、対象を選ぶ条件に書く予約のステータスを間違えた場合を試します。</p>
          {show('対象が0人になった場合を見る', () => setScene('zero'))}
          <p>
            対象は0人でしたが、例外は発生しません。終了ステータスは0で、<code>task_runs</code>{' '}
            にも成功として記録されました。翌日にイベントがない日もあるので、0人というだけでは間違いだと判断できません。そこで、保存した結果を別の書き方で数えます。
          </p>
          <CodeBlock title="app/models/event_reminder.rb（追加するメソッド）" lang="rb" code={extractRegion(reminder, 'missing')} />
          <p>
            19時15分になるまでは、行がまだ保存されていなくても異常ではないので、0を返します。<code>select(:reservation_id)</code>{' '}
            でリマインドの行がある予約番号を調べ、その番号を除いて数えます。翌日のイベントに予約中なのに、リマインドの行がない人数です。申し込みは18時に締め切っているので、行がすべて保存されていれば0人になります。<code>EventReminder.targets</code>{' '}
            を使わずに条件を書き直したのは、同じメソッドで数えると、同じ間違いの影響を受けるからです。実習では19時15分に3人という結果が出て、間違いに気づきました。
          </p>
          <p>3つの方法で、問題に気づいた時刻を比べます。</p>
          <Rows label="確認の方法ごとの、気づいた時刻" columns={['19時の実行で起きたこと', ...checks]} rows={noticeRows} />
          <p>
            ふだんはすべての定期実行のタスクで「最後に成功した時刻」を確認し、抜けると参加者が困るタスクには件数の照合も追加します。失敗したときの通知も原因をすぐに調べられるように残しておきます。
          </p>
          <p>
            毎回成功していても、少しずつ長くなるタスクがあります。月末の請求のように件数が増え続けるタスクでは、<code>task_runs</code>{' '}
            に始まった時刻のカラムも足し、実行時間と件数を月ごとに並べます。1か月に10分ずつ延びていて、終わらせる時刻までの余裕が60分なら、6か月後にはなくなります。その前に、SQLの見直し（第80章）やジョブの分割（第69章）を始めます。
          </p>
          <p>
            第55章で調べた、キューの最も古いジョブの待ち時間も、同じURLで確認できるようにしておきます。5分を超えたら503を返すと、Sidekiqが停止したことや、ジョブの処理が追いついていないことにも気づけます。
          </p>
          <Hint>
            外部から開けるURLを用意できないときは、タスクが成功するたびに監視サービスのURLへリクエストを送る方法もあります。予定の時刻を過ぎてもリクエストが届かなければ、監視サービスが担当者に通知します。この方法をハートビート監視と呼びます。どの方法でも、設定した後にわざとタスクを止め、通知が届くことを確認します。
          </Hint>
          <Decision
            label="会計データのバックアップ"
            hint="会計システムのデータベースを毎晩ファイルに書き出しています。タスクは毎晩、終了ステータス0で終わっていました。ところが、先週からファイルの大きさが20バイトになっていたことに今日気づきました。まず何を追加しますか。"
            options={[
              [
                'ファイルの大きさを、前日のファイルと比べる処理',
                '処理が終わったことに加えて、できたファイルが使えそうかも確認できます。大きさが急に変わったら通知します。定期的に別のデータベースへ復元し、中身を確認する作業も予定に入れます。',
                true,
              ],
              [
                '失敗したときの通知',
                '終了ステータスは毎晩0だったので、通知は1回も届かなかったはずです。書き出すコマンドが失敗しても、パイプの後ろの圧縮コマンドが成功すれば、終了ステータスは0になります。gzipではこのとき、中身のない20バイトのファイルができます。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>19時ちょうどに再起動した日の予定は実行されるか</h2>
          <p>
            定期実行の仕組みはcronだけではありません。予約サービスでは <code>job01</code>{' '}
            でSidekiqを動かしているので、sidekiq-cronも使えます。sidekiq-cronは決めた時刻にジョブをエンキューする機能をSidekiqに追加するgemです。タスクと同じ処理をジョブに書き、予定をYAMLのファイルに書きます。
          </p>
          <CodeBlock title="app/jobs/prepare_reminders_job.rb" lang="rb" code={extractRegion(job, 'job')} />
          <CodeBlock title="config/schedule.yml" lang="yml" code={schedule.trim()} />
          <p>
            <code>cron</code>{' '}
            にはcrontabと同じ5つの値を書き、最後にタイムゾーンも指定できます。タイムゾーンを省略すると、環境変数 <code>TZ</code> があればその値を、なければ <code>config.time_zone</code>{' '}
            を使います。<code>TZ=UTC</code> を設定した環境で <code>0 19 * * *</code>{' '}
            を試すと、日本時間の4時になりました。どのサーバーで動かしても同じ時刻になるように、予定に書いておきます。
          </p>
          <p>
            第56章の <code>DispatchMessagesJob</code> の予定も同じファイルに書きます。<code>cron</code> に <code>* * * * *</code>{' '}
            と指定すると、1分ごとに実行されます。
          </p>
          {show('sidekiq-cronを、2台で動かした場合を見る', () => setPlan({ engine: 'sidekiq-cron', plan: 'once', stop: 'running' }))}
          <p>
            Sidekiqを2台で動かしても、エンキューされるのは1回です。どちらのプロセスも同じ予定を調べますが、予定の時刻を先にRedisへ記録できた方だけがエンキューします。
          </p>
          <h3>停止している間に過ぎた予定</h3>
          <p>デプロイでSidekiqを再起動している間に19時になった場合を試します。</p>
          {show('40秒停止した場合を見る', () => setPlan({ engine: 'sidekiq-cron', plan: 'once', stop: 'short' }))}
          <p>
            19時0分30秒に起動したSidekiqが、19時の予定を実行しました。sidekiq-cronは過ぎてから60秒以内の予定なら実行します。「5分停止した」に切り替えると、実行されません。その日のリマインドは誰にも届かないことになります。
          </p>
          {show('Solid Queueが40秒停止した場合を見る', () => setPlan({ engine: 'solid_queue', plan: 'once', stop: 'short' }))}
          <p>
            第56章で試したSolid Queueにも、定期実行の機能があります。起動したときに次の予定を計算するので、40秒の停止でも19時の予定は実行されませんでした。cronも同じように、停止している間に過ぎた予定は実行しません。どの仕組みを選んでも、予定どおりに1回だけ実行されるとは限らないということです。
          </p>
          <h3>繰り返し実行して抜けを防ぐ</h3>
          <p>
            1人1行で保存するタスクは、何度実行しても結果が変わりません。そこで、19時から22時台まで15分おきに実行するように、予定を <code>*/15 19-22 * * * Asia/Tokyo</code> に変えます。
          </p>
          {show('15分おきに変え、5分停止した場合を見る', () => setPlan({ engine: 'sidekiq-cron', plan: 'often', stop: 'long' }))}
          <p>
            19時の予定は抜けましたが、19時15分の実行が3人分の行を保存します。一時的にデータベースへ接続できなかった場合も、次の実行で保存できます。その後の実行では、すでにある行は追加されません。
          </p>
          <p>
            予定を変えたら <code>LIMITS</code> の値も直します。最後の22時45分から翌日の19時までは20時間15分なので、これに余裕を加えた長さにします。22時台で終えるのは、日付が変わると <code>Date.tomorrow</code>{' '}
            が次の日を指し、夜中にメールを送ることになるからです。
          </p>
          <h3>仕組みごとの違い</h3>
          <p>実習の3つに、よく使われるほかの方法も加えて比べます。</p>
          <Rows
            label="定期実行の仕組みの比較"
            columns={['仕組み', '2台で動かしたとき', '停止中に過ぎた予定', '予定の変更を反映する方法', '向いている処理']}
            rows={[
              ['cron', '2台がそれぞれ実行する', '実行しない', 'crontabを更新する', 'サーバーごとに必要な作業'],
              [
                'systemdのtimer',
                '2台がそれぞれ実行する',
                'Persistent=true を書くと、起動した後に1回実行する',
                'ユニットファイルを更新する',
                'サーバーごとに必要で、抜けると困る作業',
              ],
              ['sidekiq-cron', '1回だけ', '60秒以内なら実行する', 'Sidekiqを再起動する', 'Sidekiqを使うアプリの処理'],
              ['Solid Queue', '1回だけ', '実行しない', 'Solid Queueを再起動する', 'Solid Queueを使うアプリの処理'],
              [
                'EventBridge SchedulerとECS',
                '1つの予定に少なくとも1回（まれに2回以上）',
                'アプリのサーバーが停止していても起動する。起動に失敗すると、最大24時間リトライする',
                'AWSの設定を更新する',
                '長い処理や、メモリを多く使う処理',
              ],
              [
                'EventBridge SchedulerとAWS Batch',
                '1つの予定に少なくとも1回（まれに2回以上）',
                'アプリのサーバーが停止していても起動する。処理が失敗すると、設定した回数までBatchがリトライする',
                'AWSの設定を更新する',
                '数時間かかる処理や、大量のデータの処理',
              ],
            ]}
          />
          <p>
            EventBridge Schedulerを使う2つは、アプリのサーバーとは別の場所で処理を動かす方法です。ECSは、アプリと実行に必要なものを1つにまとめたコンテナを動かすAWSのサービスです。EventBridge Schedulerは決めた時刻にECSやAWS
            Batchの処理を起動します。AWS Batchは処理をキューに入れ、空いている計算機で順に実行します。コンテナは第75章で扱います。
          </p>
          <p>
            ふだんは、すでに動かしていて、停止したら気づける仕組みを選びます。予約サービスでは、メールの送信にも使っているSidekiqが止まればすぐに分かるので、sidekiq-cronを選びました。<code>app01</code>{' '}
            のcrontabに書いたリマインドの行は消します。残しておくと、2つの仕組みが同じ処理を実行するからです。
          </p>
          <p>
            <code>bin/cron</code>{' '}
            が送っていた失敗の通知もなくなるので、失敗したジョブは第55章の管理画面で調べます。ジョブも <code>task_runs</code>{' '}
            に同じ名前で記録するため、最後に成功した時刻と件数の照合は、前の節で作ったURLで続けられます。
          </p>
          <p>
            cronは、ログの整理のようにサーバーごとに必要でRailsを使わない作業に向いています。ECSやAWS
            Batchを検討するのは、処理が長くてSidekiqの再起動のたびに中断される場合や、多くのメモリを使うのでほかのジョブと分けたい場合です。どれを選んでも、2回実行された場合と実行されなかった場合への対策は必要です。
          </p>
          <Hint>
            crontabの内容をRubyで書くwheneverというgemもあります。<code>config/schedule.rb</code>{' '}
            からcrontabを作り、デプロイのときに登録します。すでにcronを使っているアプリを引き継いだら、設定ファイルとサーバーの <code>crontab -l</code> の両方を確認してください。手で追加された予定が残っていることがあります。
          </Hint>
          <Decision
            label="40分かかる在庫の集計"
            hint="倉庫の在庫を集計する処理に、毎晩40分かかります。アプリではSidekiqを使っていて、夜間にもデプロイすることがあります。どこで実行しますか。"
            options={[
              [
                'sidekiq-cronから、1つのジョブとして実行する',
                'デプロイでSidekiqを再起動すると、ジョブは途中で中断され、最初からやり直しになります。この方法を選ぶなら、倉庫ごとに短いジョブへ分けます。',
                false,
              ],
              [
                'EventBridge Schedulerから、ECSの処理として起動する',
                'Sidekiqの再起動に影響されず、使うメモリの量も別に決められます。起動に失敗したときの通知と、まれに2回起動されたときの対策は、自分で用意します。',
                true,
              ],
            ]}
          />
        </>
        <ReminderJobs show={show} select={setJobs} />
      </Reading>
    </>
  )
}
