import type { ReactNode } from 'react'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { Hint } from '../../components/Lesson'
import { Decision, Rows } from '../../components/Workshop'
import { backlogData, backlogRows, firstPile, pickCase, planned, type Pile } from '../../labs/notices/backlog'
import jobs from '../../../examples/job_backlog/jobs.rb?raw'
import look from '../../../examples/job_backlog/look.rb?raw'
import move from '../../../examples/job_backlog/move.rb?raw'

const [same, limited, moved, split, batch] = ['same', 'limited', 'moved', 'split', 'batch'].map(pickCase)
const last = (at: number[]) => Math.round(at.at(-1)!)
const [size, latency, kinds] = moved.look!
const columns = ['実行のしかた', '3人の確認メール', '600人へのお知らせ', '拒否された送信']

export function Backlog({ show, select }: { show: (label: string, action?: () => void) => ReactNode; select: (v: Pile) => void }) {
  const use = (part: Partial<Pile>) => () => select({ ...firstPile, ...part })
  return (
    <>
      <h2>お知らせを送っている間、確認メールが届かなかった</h2>
      <p>
        第54章で作った「次のイベントのお知らせ」を、受け取ることを選んだ会員の全員に送ります。宛先は1人ずつ分けるので、ジョブも1人に1件です。
      </p>
      <CodeBlock title="app/jobs/news_job.rb" lang="rb" code={extractRegion(jobs, 'news')} />
      <p>
        ステージング環境にテスト用の会員を{backlogData.people}
        人登録し、お知らせのジョブをエンキューしました。その直後に、伊藤さん、青木さん、森さんがイベントに申し込みました。3人に確認メールが届いたのは
        {last(same.confirmed)}秒後でした。
      </p>
      <p>
        <code>NewsJob</code> と <code>ConfirmationJob</code> は、同じ <code>mailers</code>{' '}
        キューに追加されます。キューのジョブは追加した順に取り出されるので、3人の確認メールは{backlogData.people}件のお知らせが終わるまで待ちます。
      </p>
      <p>
        実習は、会員が6万人に増えた場合の計算です。1件に0.25秒かかり、スレッドが5本なら、今申し込んだ人に確認メールが届くのは50分後になります。
      </p>
      <h3>たまっているジョブの種類を数える</h3>
      <p>
        「確認メールが届かない」という問い合わせが増えたら、<code>mailers</code>{' '}
        キューに何がたまっているかを調べます。管理画面の「キュー」に表示されるのは合計の件数なので、種類ごとの件数はRailsコンソールで数えます。
      </p>
      <CodeBlock title="件数、待ち時間、種類を調べる（Railsコンソール）" lang="rb" code={extractRegion(look, 'look')} />
      <Shell
        lang="txt"
        title="お知らせをエンキューしてから約3秒後の結果"
        code={[size, latency, JSON.stringify(kinds).replaceAll('":', '" => ').replaceAll(',', ', ')].join('\n')}
      />
      <p>
        <code>display_class</code> はジョブのクラス名を返します。確認メールは3件だけで、残りはお知らせでした。30万件をすべて数えたときは、約
        {Math.round(backlogData.memory.all_seconds)}秒かかりました。<code>queue.first(1000)</code>{' '}
        とすればすぐに終わりますが、読み込むのは最後に追加された1,000件だけなので、その前に追加されたジョブを見落とすことがあります。
      </p>
      <p>
        1分ほど待って、もう一度 <code>size</code> を調べます。件数が減っていなければ、管理画面の次の場所を順に見ます。
      </p>
      <Rows
        label="件数が減らないときに調べること"
        columns={['見る場所', '分かること', '減らない原因の例']}
        rows={[
          ['「実行中」のプロセス', 'Sidekiqが動いているか、どのキューを処理しているか', 'Sidekiqが停止している。-q に mailers がない'],
          ['「実行中」のジョブの開始時刻', '1件に何秒かかっているか', '配信サービスの応答を待ち続けている'],
          ['「再試行」のエラー', '失敗とリトライを繰り返していないか', '配信サービスに拒否されている'],
        ]}
      />
      <h3>空になるまでの時間を計算する</h3>
      <p>
        件数が減っているなら、空になるまでの時間を計算し、そのまま待てるかどうかを決めます。1秒に処理できる件数は「スレッドの数 ÷
        1件の秒数」です。1件の秒数はSidekiqのログの <code>elapsed</code> で分かります。{backlogData.people}
        人に送ったときは約{same.elapsed!.toFixed(2)}秒だったので、5本のスレッドでは{planned}秒かかる計算です。実際の記録ともほぼ同じでした。
      </p>
      <p>処理している間にも、新しいジョブが追加されます。1秒に処理できる件数から、1秒に追加される件数を引いた数が、減る速さです。</p>
      {show('1秒に10件ずつ追加される場合を計算する', use({ arriving: 10 }))}
      <p>
        6万件が空になるまでの時間は、50分から1時間40分に延びました。「1秒に追加される件数」を20件にすると、いつまで待っても減りません。スレッドを増やすか、1件の時間を短くするか、追加を止める必要があります。
      </p>
      <h3>確認メールのジョブを別のキューに移す</h3>
      <p>
        申し込んだ人を50分も待たせられないので、確認メールのジョブだけを <code>urgent</code>{' '}
        というキューに移し、先に送信します。動いているSidekiqは <code>urgent</code>{' '}
        を処理しないため、<code>urgent</code> だけを処理するプロセスを追加で起動します。<code>sidekiq.service</code> を{' '}
        <code>sidekiq-urgent.service</code> という名前でコピーし、起動するコマンドを次のように変えました。
      </p>
      <CodeBlock
        title="/etc/systemd/system/sidekiq-urgent.service（変更した行）"
        lang="systemd"
        code="ExecStart=/usr/bin/env bundle exec sidekiq -c 3 -q urgent"
      />
      <p>
        <code>sudo systemctl daemon-reload</code> でこのファイルを読み込み、<code>sudo systemctl start sidekiq-urgent</code>{' '}
        で起動してから、Railsコンソールでジョブを移します。
      </p>
      <CodeBlock title="確認メールのジョブをurgentキューに移す（Railsコンソール）" lang="rb" code={extractRegion(move, 'move')} />
      <p>
        <code>delete</code>{' '}
        はキューから削除できたときに真を返します。Sidekiqが先に取り出していれば偽になるので、そのジョブは移しません。先に追加してから削除すると、2つのSidekiqが同じジョブを実行し、確認メールが2通届くことがあります。
      </p>
      <p>
        ステージング環境では、お知らせをエンキューしてから{moved.moved_at}秒後に3件を移し終え、{moved.confirmed.at(-1)}
        秒後には3人にメールが届きました。お知らせの送信も止まっていません。削除した直後にRedisとの接続が切れると、その1件は失われます。
        <code>moved</code> が移す前に数えた件数より少なければ、確認メールが届いていない予約を調べて送り直します。
      </p>
      <p>
        移した後に申し込んだ人の確認メールは、また <code>mailers</code>{' '}
        の最後に追加されます。お知らせを送り終えるまで、同じコードを繰り返し実行します。何時間も続くときは、
        <code>ConfirmationJob</code> の <code>queue_as</code> を <code>:urgent</code>{' '}
        に変えてデプロイし、その前に追加されたジョブを移します。追加したプロセスは、<code>urgent</code>{' '}
        が空になってから停止します。<code>queue_as</code>{' '}
        を変えていたら、先に元へ戻してデプロイします。戻さずに停止すると、その後に申し込んだ人の確認メールは送信されません。
      </p>
      <p>
        第57章で説明する <code>retry_on</code> を書いたジョブは、リトライするときに元の <code>mailers</code>{' '}
        キューへ戻ります。Active Jobが最初のキューの名前を、ジョブのデータの中にも保存しているからです。
      </p>
      <h3>スレッドを増やすときに調べる上限</h3>
      <p>お知らせを早く送り終えるために、スレッドを10本に増やす方法も試しました。</p>
      <Rows label="スレッドの数と、メールが届くまでの時間" columns={columns} rows={backlogRows(['same', 'threads', 'limited'])} />
      <p>
        スレッドを2倍にすると、かかる時間は半分になりました。ところが、SMTPサーバーが受け付ける数を1秒に30通までにすると、{limited.rejected}
        回の送信が次のレスポンスで拒否されました。
      </p>
      <Shell lang="txt" title="上限を超えたときのSMTPサーバーのレスポンス" code="454 Throttling failure: Maximum sending rate exceeded" />
      <p>
        拒否されたジョブは失敗として扱われ、Sidekiqが15秒以上たってからリトライします。お知らせを送り終えるまでの時間は、スレッドが5本のときより長くなりました。確認メールの送信が拒否されることもあり、そのときは申し込んだ人をさらに待たせます。
      </p>
      <p>
        Amazon
        SESも上限を超えた送信に同じレスポンスを返します。上限は、利用を申請するまでは1秒に1通で、申請した後はアカウントごとに違います。スレッドを増やす前に、1秒に送信できる数を配信サービスの管理画面で調べ、MySQLのコネクションの上限も第66章の方法で確認します。24時間に送信できる数にも上限があり、お知らせで使い切ると、確認メールも送信できません。
      </p>
      {show('10本のスレッドで、上限が1秒に14通の場合を計算する', use({ threads: 10, cap: '14' }))}
      <h3>お知らせのキューを分けておく</h3>
      <p>
        次に送るときに備えて、お知らせを <code>bulk</code> キューに追加するように変更しました。先に、Sidekiqを起動するコマンドの最後に{' '}
        <code>-q bulk</code> を加えて再起動します。その後で <code>NewsJob</code> の <code>queue_as</code> を <code>:bulk</code>{' '}
        に変えてデプロイします。
      </p>
      <CodeBlock
        title="/etc/systemd/system/sidekiq.service（変更した行）"
        lang="systemd"
        code="ExecStart=/usr/bin/env bundle exec sidekiq -c 5 -q mailers -q default -q bulk"
      />
      <Rows label="キューの分け方と、メールが届くまでの時間" columns={columns} rows={backlogRows(['split', 'batch', 'apart'])} />
      <p>
        確認メールは{split.confirmed.at(-1)}秒後に届くようになりました。Sidekiqのスレッドは1件を終えるたびに <code>mailers</code>{' '}
        から順にジョブを探します。確認メールが待つのは、実行中のお知らせが1件終わるまでです。
      </p>
      <p>
        1件のジョブで120人に送信するように書くと、同じ設定でも{last(batch.confirmed)}
        秒かかりました。5本のスレッドがすべてお知らせの送信に使われ、どれかが終わるまで確認メールを取り出せないからです。1件が長いジョブは、1人分ずつに分けるか、<code>bulk</code>{' '}
        だけを処理するSidekiqを別に起動します。
      </p>
      <Hint>
        キューはRedisのメモリに保存されます。<code>NewsJob</code> を30万件追加すると、約{backlogData.memory.megabytes}
        MBを使いました。メモリの上限に達したときの動作は第82章で調べます。
      </Hint>
      <Decision
        label="セールのお知らせ"
        hint="通販サイトでセールのお知らせを20万件エンキューしたところ、注文の確認メールが届かなくなりました。Sidekiqは1秒に48通を送信しています。配信サービスの上限は1秒に50通です。どのように対応しますか。"
        options={[
          [
            '注文の確認メールのジョブを別のキューに移し、先に送信する',
            'お知らせを続けながら、注文の確認メールを先に届けられます。合計が1秒に50通を超えないように、お知らせに使うスレッドを減らします。',
            true,
          ],
          [
            'スレッドを4倍に増やす',
            '1秒に50通を超えた分は拒否されます。お知らせが早く終わらないうえに、注文の確認メールも拒否されることがあります。',
            false,
          ],
          [
            'キューを空にして、注文の確認メールだけを送り直す',
            '注文の確認メールのジョブも消えるので、届いていない注文を探す作業が必要です。お知らせも、誰に送信済みかを調べないと再開できません。',
            false,
          ],
        ]}
      />
      <p>
        残る問題は、予約が確定したのにジョブがエンキューされない場合です。次の章で、処理の途中でプロセスを終了させて調べます。
      </p>
    </>
  )
}
