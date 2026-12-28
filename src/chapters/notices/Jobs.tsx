import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, Shell, extractRegion } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { argumentsOf, jobData, nativeRows, payload, pickChange, webData, webVisits, type Broken, type WorkerView } from '../../labs/notices/jobs'
import { firstPile, type Pile } from '../../labs/notices/backlog'
import { Backlog } from './Backlog'
import { BacklogLab } from './BacklogLab'
import { AnswerLab, ArgumentLab, QueueLab, SpecLab, type AnswerView, type ArgumentView } from './JobLab'
import job from '../../../examples/confirmation_job/job.rb?raw'
import spec from '../../../examples/confirmation_job/job_spec.rb?raw'
import native from '../../../examples/confirmation_job/sidekiq_class.rb?raw'
import unit from '../../../examples/confirmation_job/sidekiq.service?raw'
import webRoutes from '../../../examples/sidekiq_web/routes.rb?raw'
import waiting from '../../../examples/sidekiq_web/waiting.rb?raw'

export function MailJobs({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [answer, setAnswer] = useState<AnswerView>({ where: 'now', speed: 'slow' })
  const [worker, setWorker] = useState<WorkerView>('stopped')
  const [argument, setArgument] = useState<ArgumentView>({ kind: 'copied', change: 'renamed' })
  const [broken, setBroken] = useState<Broken>('none')
  const [pile, setPile] = useState<Pile>(firstPile)
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <AnswerLab view={answer} select={setAnswer} />
        ) : tab === 1 ? (
          <QueueLab view={worker} select={setWorker} />
        ) : tab === 2 ? (
          <ArgumentLab view={argument} select={setArgument} />
        ) : tab === 3 ? (
          <SpecLab broken={broken} select={setBroken} />
        ) : (
          <BacklogLab pile={pile} select={setPile} />
        )}
      </Panel>
      <Reading id="55" tab={tab}>
        <>
          <h2>メールの送信が終わるまで、完了画面が表示されなかった</h2>
          <p>
            配信サービスのSMTPサーバーのレスポンスが遅い日に、伊藤さんから「ボタンを押しても画面が変わらない」と連絡がありました。第54章で使った{' '}
            <code>deliver_now</code>{' '}
            は、SMTPサーバーがメールを受け付けるまで次の行に進みません。受け付けに3秒かかると、完了画面が表示されるのも3秒以上遅れます。
          </p>
          {show('リクエストの処理中に送信し、3秒かかる場合を見る', () => setAnswer({ where: 'now', speed: 'slow' }))}
          <p>
            予約はメールを送信する前に確定しています。待ち時間が延びた原因は、完了画面の表示には必要のないメールの送信です。送信が終わるまでの間、このリクエストを処理しているPumaのスレッドは、ほかの人のリクエストを処理できません。
          </p>
          <h3>ジョブとキュー</h3>
          <p>
            そこで、メールの送信を別のプロセスで後から実行します。「予約番号1の確認メールを送信する」のように、実行する処理の種類と引数をデータとして保存しておき、別のプロセスがそれを読み込んで実行します。このデータをジョブと呼びます。リクエストの処理とは別に実行するので、バックグラウンドジョブとも呼びます。
          </p>
          <p>
            ジョブは実行されるまでキューに保存します。キューは先に追加したものから順に取り出すデータ構造です。ジョブをキューに追加することをエンキューと呼びます。キューからジョブを取り出して実行するプロセスを、この教材ではワーカーと呼びます。Pumaの設定にある{' '}
            <code>workers</code> とは別のものです。
          </p>
          <CodeBlock title="app/jobs/confirmation_job.rb" lang="rb" code={extractRegion(job, 'job')} />
          <CodeBlock title="app/controllers/reservations_controller.rb" lang="rb" code={extractRegion(job, 'create')} />
          <p>
            <code>perform_later</code> はメールを送信せず、ジョブをエンキューします。後でワーカーが同じ引数で <code>perform</code>{' '}
            を呼び出します。このように、ジョブを定義し、エンキューして実行するためのRailsの機能がActive Jobです。<code>queue_as</code>{' '}
            と、予約のステータスを確認する行は、「ワーカーとキュー」と「ジョブの引数」の節で説明します。
          </p>
          <p>
            メールを送信するだけなら、ジョブを定義せずに{' '}
            <code>ReservationMailer.confirmed(reservation).deliver_later</code>{' '}
            と書いてもエンキューできます。Action Mailerに用意されているジョブが、後でメールを作成して送信します。この教材では送信する直前に予約のステータスを確認するので、自分でジョブを定義します。
          </p>
          {show('ジョブで送信し、3秒かかる場合を見る', () => setAnswer({ where: 'later', speed: 'slow' }))}
          <p>
            完了画面は1秒もかからずに表示されました。レスポンスを返した時点で、SMTPサーバーが受け付けたメールは
            {jobData.answers.find((a) => a.where === 'later' && a.smtp === 'slow')!.at_response}
            通です。メールはその後に送信されました。ワーカーはレスポンスが返るのを待たずにジョブを実行するので、SMTPサーバーがすぐに受け付ける日には、完了画面より先にメールが届くこともあります。
          </p>
          <h3>送信に失敗したジョブ</h3>
          <p>SMTPサーバーに接続できない場合も試します。</p>
          {show('ジョブで送信し、SMTPサーバーに接続できない場合を見る', () => setAnswer({ where: 'later', speed: 'closed' }))}
          <p>
            第54章ではメールの送信に失敗すると500が返りましたが、今度は完了画面が表示されました。失敗したのはジョブで、時間を置いてリトライするために残っています。リトライの回数と間隔は第57章で決めます。
          </p>
          <p>レスポンスを見ただけでは、メールを送信できたかどうかは分かりません。何を確認すると何が分かるかをまとめます。</p>
          <Rows
            label="レスポンスとジョブから分かること"
            columns={['調べた記録', '分かること', 'まだ分からないこと']}
            rows={[
              ['レスポンスの303', '予約が確定し、ジョブがエンキューされた', 'メールを送信したか'],
              ['ジョブの正常終了', 'SMTPサーバーがメールを受け付けた（キャンセル済みの予約を除く）', '本人に届いたか'],
            ]}
          />
          <p>
            完了画面の文言も変更します。画面を表示する時点ではメールの送信が終わっているとは限らないので、「確認メールを送信しました」とは書けません。「予約を受け付けました。確認メールは数分以内にお送りします」と書き、予約番号も表示します。
          </p>
          <Decision
            label="領収書のPDF"
            hint="通販サイトで、領収書のPDFを作成するのに20秒かかります。注文した人が「領収書を作成する」を押したら、どのようなレスポンスを返しますか。"
            options={[
              [
                'ジョブをエンキューし、「作成中です」と表示する',
                '画面はすぐに変わります。作成が終わったことをどのように通知するか、失敗したときに何を表示するかも決めておく必要があります。',
                true,
              ],
              [
                '作成が終わってからPDFを返す',
                '20秒間、画面は変わりません。待ちきれずにもう一度押す人がいると、同じPDFを作成する処理が重複します。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>予約は3件あるのに、メールは1通も送信されていなかった</h2>
          <p>
            ジョブを使うコードをデプロイした翌朝、名簿には3人の名前があるのに、誰にも確認メールが届いていませんでした。Pumaは動いていましたが、ジョブを実行するSidekiqを起動していなかったのです。
          </p>
          <p>
            Sidekiqはキューからジョブを取り出して実行するソフトウェアで、Pumaとは別のプロセスとして動きます。Active Jobがジョブをエンキューする先は、環境ごとの設定ファイルで指定します。
          </p>
          <CodeBlock title="config/environments/staging.rb" lang="rb" code="config.active_job.queue_adapter = :sidekiq" />
          {show('Sidekiqを停止したまま、3人が申し込んだ場合を見る', () => setWorker('stopped'))}
          <p>
            「最初から」を押し、「次へ」で1人ずつ進めてください。予約とジョブが同じ数だけ増えていきます。参加者には完了画面が表示され、エラーも発生しません。レスポンスだけを見ていると、この状態には気づけません。
          </p>
          <h3>Redisに保存されるキュー</h3>
          <p>
            SidekiqはキューをRedisに保存します。Redisはキーと値の組をメモリ上に保存して読み書きするサーバーです。Railsがジョブを追加し、Sidekiqが取り出します。どちらのプロセスにも、接続するRedisのURLを環境変数{' '}
            <code>REDIS_URL</code> で指定しました。
          </p>
          <p>
            Sidekiqが停止していた間のキューを、Redisにコマンドを送信する{' '}
            <code>redis-cli</code> で調べました。<code>mailers</code> キューのジョブは <code>queue:mailers</code>{' '}
            というキーのリストに入っています。<code>LLEN</code> はリストに入っている要素の数を返すコマンドです。
          </p>
          <Shell lang="txt" title="キューにあるジョブの件数" code={`$ redis-cli LLEN queue:mailers\n${jobData.length}`} />
          <CodeBlock title="最初に取り出されるジョブ（一部）" lang="json" code={payload} />
          <p>
            キューには3件のジョブがありました。<code>job_class</code> はジョブのクラス名、<code>arguments</code> は{' '}
            <code>perform_later</code>{' '}
            に渡した引数です。引数は予約番号の1だけで、メールの本文も、伊藤さんのメールアドレスも含まれていません。本文は、ワーカーがジョブを実行するときに作成します。
          </p>
          <h3>キューの名前と順番</h3>
          <p>
            <code>ConfirmationJob</code> では <code>queue_as :mailers</code>{' '}
            でキューを指定しました。指定しなければ <code>default</code>{' '}
            キューに追加されます。キューを分けて、Sidekiqの起動時に <code>mailers</code>{' '}
            を先に指定すると、時間のかかる集計のジョブが <code>default</code>{' '}
            にたまっていても、メールのジョブを先に取り出せます。ただし、実行中のジョブは中断されません。すべてのスレッドが集計を実行している間は、どれかが終わるまで待ちます。
          </p>
          {show('defaultキューだけを処理するSidekiqを起動する', () => setWorker('default'))}
          <p>
            Sidekiqは起動しましたが、ジョブは減りません。Sidekiqがジョブを取り出すのは、起動時に指定したキューだけです。何も指定しなければ、<code>default</code> だけを処理します。プロセスが動いているかどうかに加えて、キューに残っているジョブの件数も確認します。
          </p>
          {show('mailersキューも処理するSidekiqを起動する', () => setWorker('both'))}
          <p>
            3通とも送信されました。ジョブがRedisに残っていれば、ワーカーが停止していた間の分も後から実行できます。このとき、Sidekiqはジョブの開始と終了を1行ずつログに出力します。<code>pid</code> はプロセスの番号、<code>jid</code>{' '}
            はジョブごとのID、<code>elapsed</code> は実行にかかった秒数です。
          </p>
          <Shell lang="txt" title="Sidekiqのログ（一部。時刻とIDは教材用の値）" code={jobData.log.join('\n').replace(/ tid=\w+|\.000(?=Z)/g, '')} />
          <h3>管理画面を開ける人を限る</h3>
          <p>
            Sidekiqには、キューに残っているジョブやリトライを待っているジョブをブラウザで確認できる管理画面が付属しています。使うにはルートで管理画面のURLを決めます。
          </p>
          <CodeBlock title="config/routes.rb（一部）" lang="rb" code={extractRegion(webRoutes, 'guard')} />
          <p>
            <code>mount</code> は別のRackアプリをURLに割り当てるメソッドです。<code>Sidekiq::Web</code>{' '}
            は第31章で調べた <code>call</code> を持っているので、コントローラーを書かなくても、<code>/sidekiq</code>{' '}
            から始まるリクエストを受け取って画面を返せます。
          </p>
          <p>
            第31章では <code>constraints</code>{' '}
            に正規表現を書きました。ここでは処理を渡し、結果が真のときだけルートが一致するようにしています。<code>operator?</code>{' '}
            は、運営の担当者のアカウントなら真を返すメソッドです。アカウントのテーブルに真偽値のカラム <code>operator</code>{' '}
            を追加すると、Railsが定義します。
          </p>
          <p>
            管理画面へのリクエストは <code>ApplicationController</code>{' '}
            を通らず、<code>before_action</code> に書いたログインの確認が実行されないので、ルートで確認します。
          </p>
          <p>
            <code>mount</code> だけを書いた場合と、開いた結果を比べました。
          </p>
          <Rows label="管理画面を開いた結果" columns={['開いた人', 'mountだけを書く', 'ルートで確認する']} rows={webVisits} />
          <p>
            <code>mount</code>{' '}
            だけを書くと、URLを知っている人は誰でも開けました。ジョブに渡した引数を読めるだけではありません。ログインしていない人が削除のリクエストを送ると、キューに残っていた3件のジョブは{webData.left.open}
            件になりました。ルートで確認すると404が返り、{webData.left.guarded}
            件とも残ります。デプロイした後は、ログインしていないブラウザで <code>/sidekiq</code>{' '}
            を開き、404になることを確かめます。
          </p>
          <h3>最も古いジョブの待ち時間</h3>
          <p>管理画面の「キュー」を開くと、「レイテンシ」の列に、最も古いジョブが待っている秒数が表示されます。同じ値はコードでも調べられます。</p>
          <CodeBlock title="最も古いジョブの待ち時間を調べる" lang="rb" code={extractRegion(waiting, 'waiting')} />
          <Shell lang="txt" title="ワーカーが停止した翌朝9時の結果" code={webData.waiting} />
          <p>
            <code>latency</code>{' '}
            は、最も古いジョブがエンキューされてからの秒数を返します。1,000件あっても次々に実行されていれば、メールはほとんど遅れません。反対に、1件しかなくても1時間待っていれば、その人のメールは1時間遅れています。そこで、件数ではなく待ち時間を監視し、確認メールなら5分を超えたときに担当者へ通知します。通知する仕組みは第59章で作ります。
          </p>
          <h3>systemdでの起動と、デプロイ時の再起動</h3>
          <p>
            Sidekiqが停止したままにならないように、第23章のPumaと同じくsystemdで起動します。ユニットファイルは <code>puma.service</code>{' '}
            とほとんど同じですが、起動するコマンドのほかに <code>Type</code> と <code>Restart</code> の指定が違います。
          </p>
          <CodeBlock title="/etc/systemd/system/sidekiq.service" lang="systemd" code={unit.trim()} />
          <p>
            <code>Type=notify</code>{' '}
            のサービスでは、Sidekiqから起動完了の通知を受け取った時点で、systemdが起動に成功したと判断します。<code>Restart=always</code>{' '}
            は正常に終了した場合も再起動する指定です。<code>-c</code> にはジョブを実行するスレッドの数、<code>-q</code>{' '}
            には処理するキューを優先する順に指定します。
          </p>
          <p>
            <code>-c</code>{' '}
            を増やすと、一度に実行できるジョブが増えます。その分だけMySQLへのコネクションと、メールの送信や決済に使うサービスへのリクエストも増えるので、先に両方の上限を調べます。コネクションの数え方は第66章で扱います。
          </p>
          <p>
            Sidekiqも起動時に読み込んだコードを使い続けます。新しいコードをデプロイしたら、Pumaだけでなく <code>sidekiq.service</code>{' '}
            も再起動します。2つを再起動する順番と、実行中のジョブが終わるのを待つ方法は、第69章で扱います。
          </p>
          <Hint>
            Redisのデータが失われることもあります。データをディスクに書き出す設定と間隔によっては、Redisが異常終了したときに、最後にエンキューしたジョブが残りません。ジョブだけに頼らず、送信するメールの情報をMySQLにも保存する方法を第56章で扱います。ジョブをMySQLに保存するSolid Queueとの違いも、第56章で調べます。
          </Hint>
          <Decision
            label="停止していたワーカー"
            hint="会議室の予約システムで、ワーカーが昨日の昼から停止していました。キューには「予約を受け付けました」と「会議は15分後です」というメールを送信するジョブが、合わせて1,200件あります。どのように対応しますか。"
            options={[
              [
                'すぐにワーカーを起動する',
                '昨日の会議について「会議は15分後です」というメールが今朝届きます。受信した人は今日の会議だと思うかもしれません。',
                false,
              ],
              [
                '種類ごとの件数を調べ、今送信しても役に立つジョブだけを残す',
                '予約を受け付けたことを伝えるメールは、遅れて届いても役に立ちます。開始前に送信するメールは、会議が終わっていたら送信しないように、ジョブの中で時刻を確認するコードに修正します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>名前を変更した後に、変更前の名前でメールが届いた</h2>
          <p>
            伊藤さんは申し込んですぐに、名前を「伊藤 光」に変更しました。ところが、届いたメールの宛名は「伊藤 様」でした。最初に作成したジョブは名前とメールアドレスを引数で受け取り、<code>CopiedMailer</code>{' '}
            というメーラーにそのまま渡していました。このメーラーは予約テーブルを調べずに、受け取った値だけでメールを作成します。
          </p>
          <CodeBlock title="app/jobs/copied_job.rb" lang="rb" code={extractRegion(job, 'copied')} />
          {show('名前とメールアドレスを渡し、後から名前を変更する', () => setArgument({ kind: 'copied', change: 'renamed' }))}
          <p>
            引数はジョブをエンキューしたときの値のままRedisに残ります。その後で予約テーブルを更新しても、Redisに保存した値は変わりません。キューにたまっているジョブが多いほど、エンキューから実行までの時間は長くなります。
          </p>
          <h3>予約番号だけを渡すジョブ</h3>
          <p>そこで、引数を予約番号だけに変更しました。</p>
          <CodeBlock title="app/jobs/confirmation_job.rb（修正の途中）" lang="rb" code={extractRegion(job, 'unchecked')} />
          {show('予約番号を渡し、後から名前を変更する', () => setArgument({ kind: 'unchecked', change: 'renamed' }))}
          <p>
            予約番号だけを渡し、<code>perform</code>{' '}
            の中で予約を読み込みます。今度は変更後の名前でメールが届きました。参加者の名前やメールアドレスをRedisに保存せずに済むので、個人情報の保存先も増えません。
          </p>
          <h3>実行時のステータスの確認</h3>
          <p>ジョブを実行するまでに変わるのは、名前だけではありません。</p>
          {show('予約番号を渡し、後から予約をキャンセルする', () => setArgument({ kind: 'unchecked', change: 'cancelled' }))}
          <p>
            キャンセルした人に「予約を受け付けました」というメールが届きました。第54章では予約が確定した直後に送信していたので、起こらなかった問題です。
          </p>
          {show('ステータスも確認し、後から予約をキャンセルする', () => setArgument({ kind: 'checked', change: 'cancelled' }))}
          <p>
            この章の最初に載せた <code>ConfirmationJob</code> は、<code>status</code> が <code>confirmed</code>{' '}
            でなければ何もせずに終了します。メールを送信する必要が今もあるかどうかを、ジョブの先頭で確認しています。
          </p>
          <h3>削除された予約</h3>
          <p>
            保存期間を過ぎた予約を削除する処理が、ジョブより先に実行されることもあります。
          </p>
          {show('ステータスも確認し、後から予約の行を削除する', () => setArgument({ kind: 'checked', change: 'deleted' }))}
          <p>
            <code>find</code> で <code>{pickChange('checked', 'deleted').error}</code>{' '}
            が発生し、ジョブは失敗しました。削除した行は元に戻らないので、リトライしても同じエラーになります。送信しなくてよいと分かっている場合は、次の1行を書くと、この例外が発生したジョブを破棄できます。
          </p>
          <CodeBlock title="app/jobs/confirmation_job.rb" lang="rb" code="discard_on ActiveRecord::RecordNotFound" />
          <p>
            ただし、予約がコミットされる前にワーカーがジョブを実行したときにも、同じ例外が発生します。その場合に破棄すると、送信するはずだったメールが送信されません。どちらの場合なのかを調べてから、この行を追加します。コミットされる前に実行される場合は、次の章で試します。
          </p>
          <h3>予約のオブジェクトを渡した場合</h3>
          <p>
            <code>ConfirmationJob.perform_later(reservation)</code>{' '}
            のように、Active Recordのオブジェクトを渡すこともできます。Redisに保存される引数を比べました。
          </p>
          <Rows
            label="ジョブに渡した値と、Redisに保存される引数"
            columns={['渡した値', 'Redisに保存される引数']}
            rows={[
              ['メールアドレス、名前、予約番号', argumentsOf('copied')],
              ['予約番号', argumentsOf('checked')],
              ['予約のオブジェクト', argumentsOf('object')],
            ]}
          />
          <p>
            オブジェクトを渡しても、保存されるのはGlobalIDだけです。GlobalIDはクラス名と予約番号を含む識別子です。ワーカーは <code>perform</code>{' '}
            を呼び出す前に予約を読み込むので、名前の変更は反映されます。予約の行が削除されていると、<code>perform</code> を呼び出す前に{' '}
            <code>{pickChange('object', 'deleted').error}</code>{' '}
            が発生します。何をエンキューし、いつデータベースから読み込むかがコードから分かるように、この教材では予約番号を渡します。
          </p>
          <h3>Sidekiqのクラスで書いたジョブ</h3>
          <p>
            Active Jobを使わずに、Sidekiqのクラスでジョブを書いているアプリもあります。<code>ConfirmationJob</code>{' '}
            を書き換えると、次のようになります。
          </p>
          <CodeBlock
            title="app/sidekiq/confirmation_job.rb（Sidekiqのクラスで書いた場合）"
            lang="rb"
            code={extractRegion(native, 'class')}
          />
          <p>
            エンキューするときは <code>ConfirmationJob.perform_async(reservation.id)</code> と書きます。<code>retry: 5</code>{' '}
            は失敗したときにリトライする回数の上限です。<code>app/workers</code> に置かれ、<code>include Sidekiq::Worker</code>{' '}
            と書かれたコードも意味は同じです。Sidekiq 6.3で名前が変わる前の書き方が残っています。
          </p>
          <p>
            先ほどの <code>discard_on</code> や、第57章で使う <code>retry_on</code>{' '}
            はActive Jobの書き方なので、このクラスには書けません。削除された予約のジョブをリトライしたくなければ、<code>find</code> を{' '}
            <code>find_by(id: reservation_id)</code> に変え、見つからなければ <code>return</code> します。
          </p>
          <p>
            渡せる値も違います。Active Jobは予約のオブジェクトや日付を変換して保存し、実行するときに元に戻します。Sidekiqのクラスに渡せるのは、文字列、数値、<code>true</code>、<code>false</code>、<code>nil</code>{' '}
            と、それらを入れた配列やハッシュだけです。同じ値を渡して比べました。
          </p>
          <Rows
            label="Active JobとSidekiqのクラスに同じ値を渡した結果"
            columns={['渡した値', 'Active Job', 'Sidekiqのクラス', '確認しない設定で保存される値']}
            rows={nativeRows.map(([name, active, checked, saved]) => [name, active, checked, <code key="saved">{saved}</code>])}
          />
          <p>
            Sidekiq 7では、渡せない値を渡すとエンキューするときに <code>ArgumentError</code>{' '}
            が発生します。6までのアプリや、<code>Sidekiq.strict_args!(false)</code>{' '}
            を設定したアプリではエラーにならず、右端の値が保存されます。予約のオブジェクトを渡しても <code>perform</code>{' '}
            に届くのは文字列なので、ジョブは予約を読み込めません。
          </p>
          <p>新しいジョブはアプリで使われている書き方に合わせます。予約番号のような数値か文字列を渡せば、どちらの書き方でも同じように動きます。</p>
          <Hint>
            エンキューした時点の値をメールに載せたい場合もあります。たとえば参加費は、後で料金が変わっても、申し込んだときの金額を載せます。その金額を予約の行に保存しておけば、予約番号を渡すだけで読み込めます。
          </Hint>
          <Decision
            label="在庫不足の通知"
            hint="倉庫で商品の在庫が10個を下回ったら、発注の担当者にメールで通知します。現在の在庫は9個です。ジョブに何を渡しますか。"
            options={[
              [
                '商品番号と、在庫数の9',
                'ジョブを実行するまでに100個入荷していても、「残り9個」と通知します。担当者は不要な発注をするかもしれません。',
                false,
              ],
              [
                '商品番号だけ',
                'ジョブを実行するときに在庫数を調べ、10個以上に戻っていれば通知しません。通知に書く在庫数も送信するときの在庫数と一致します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>ジョブのエンキュー漏れをテストで見つける</h2>
          <p>
            コントローラーを修正したときに <code>perform_later</code>{' '}
            の行を消してしまっても、画面は正しく動きます。気づくのは、メールが届かないという問い合わせを受けた後です。その前にテストで見つけられるようにします。
          </p>
          <p>
            テストではSidekiqもRedisも使いません。<code>config/environments/test.rb</code> に{' '}
            <code>config.active_job.queue_adapter = :test</code> と書くと、エンキューしたジョブは配列に追加されるだけで、実行されません。
          </p>
          <Hint>
            この設定はActive Jobのものなので、前の節で見たSidekiqのクラスには使われません。Sidekiq 7を使うアプリでは、<code>rails_helper.rb</code> に{' '}
            <code>{'require "sidekiq/testing"'}</code> と書くとRedisに保存しなくなり、<code>ConfirmationJob.jobs</code>{' '}
            でエンキューしたジョブを調べられます。Sidekiq 8.1.1からは、この行の代わりに <code>Sidekiq.testing!(:fake)</code> と書きます。
          </Hint>
          <CodeBlock title="spec/requests/confirmation_job_spec.rb" lang="rb" code={extractRegion(spec, 'enqueued')} />
          <p>
            <code>have_enqueued_job</code>{' '}
            はブロックの中でエンキューされたジョブを調べるマッチャーです。ここでは、引数、キューの名前、件数をまとめて確認しています。予約番号は申し込むまで決まらないので、
            <code>an_instance_of(Integer)</code> と書いて、引数が整数であることだけを確認します。<code>apply</code>{' '}
            は申し込みのリクエストを送信するために、このテストで定義したメソッドです。
          </p>
          {show('エンキューする行を書き忘れる', () => setBroken('forgotten'))}
          <p>1番と2番のテストが失敗しました。1番の結果から、ジョブがエンキューされていないことが分かります。2番から4番はこの後で追加するテストです。</p>
          <h3>ジョブを実行するテスト</h3>
          <p>
            エンキューされたことを確認するテストでは、<code>perform</code>{' '}
            の中の処理は一度も実行されません。そこで、ジョブを実行するテストも追加します。
          </p>
          <CodeBlock title="spec/requests/confirmation_job_spec.rb" lang="rb" code={extractRegion(spec, 'performed')} />
          <CodeBlock title="spec/requests/confirmation_job_spec.rb" lang="rb" code={extractRegion(spec, 'cancelled')} />
          <p>
            <code>perform_enqueued_jobs</code>{' '}
            は、エンキューされたジョブをその場で実行します。<code>sole</code>{' '}
            は要素が1件だけのときにその要素を返し、それ以外では例外を発生させるので、メールが1通だけであることも確認できます。3番のテストでは申し込んだ後、ジョブを実行する前に予約をキャンセルしました。エンキューから実行までの間に起きることを、テストでは決めた順番で再現できます。
          </p>
          {show('ステータスを確認する行を削除する', () => setBroken('unchecked'))}
          <p>エンキューもメールの送信も正しく動くので、1番と2番は成功します。失敗したのは3番だけです。</p>
          <h3>エンキューしてはいけない場合のテスト</h3>
          <p>
            満席で予約できなかったのに、例外を捕捉した後の行でジョブをエンキューしてしまうバグも考えられます。このバグを見つけるテストを、4番として追加します。
          </p>
          <CodeBlock title="spec/requests/confirmation_job_spec.rb" lang="rb" code={extractRegion(spec, 'refused')} />
          {show('満席で予約できなくてもエンキューする', () => setBroken('refused'))}
          <p>4番だけが失敗しました。予約できる申し込みだけを試していると、このバグは見つかりません。</p>
          <h3>テストでは確認できないこと</h3>
          <p>
            4つのテストがすべて成功しても、Sidekiqが起動しているか、<code>mailers</code>{' '}
            キューを処理しているか、SMTPサーバーに接続できるかは分かりません。ステージング環境で1件申し込み、次の順に確認します。
          </p>
          <ol>
            <li>完了画面に予約番号が表示される</li>
            <li>キューのジョブが1件増え、また0件に戻る</li>
            <li>Sidekiqのログに、このジョブの開始と終了が出力される</li>
            <li>テスト用のメールアドレスに、日本時間の開催日時を書いたメールが届く</li>
          </ol>
          <p>
            これで、Railsが返したレスポンスとジョブの終了を別々に確認できます。
          </p>
          <Decision
            label="配送を依頼するジョブ"
            hint="通販サイトで、注文を受け付けたら配送会社に配送を依頼するジョブをエンキューします。エンキューされたことを確認するテストはあります。次に追加するなら、どちらですか。"
            options={[
              [
                'ジョブを実行し、依頼した届け先と、キャンセルした注文の扱いを確認するテスト',
                'ジョブの処理にあるバグを見つけられます。注文がキャンセルされた後にジョブを実行しても、配送を依頼しないことを確認できます。',
                true,
              ],
              [
                '別の商品を注文し、エンキューされたことを確認するテスト',
                'エンキューする行は同じなので、見つけられるバグは増えません。間違った届け先で依頼していても、このテストは成功します。',
                false,
              ],
            ]}
          />
          <p>
            1件ずつの動作は、これで確認できるようになりました。次の節では、大量のジョブを一度にエンキューしたときに、ほかのメールがどれだけ遅れるかを調べます。
          </p>
        </>
        <Backlog show={show} select={setPile} />
      </Reading>
    </>
  )
}
