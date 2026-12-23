import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion } from '../../components/code'
import { usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import {
  allowed,
  boundaryData,
  changeRows,
  estimate,
  halfRefund,
  type Change,
  type Design,
  type Fact,
  type Link,
  type Plan,
  type Trouble,
} from '../../labs/lead/boundaries'
import { AdrLab, ChangeLab, CostLab, LinkLab } from './BoundariesLab'
import { SqlList } from './parts'
import billing from '../../../examples/boundaries/designs/module/app/models/billing.rb?raw'
import reservation from '../../../examples/boundaries/designs/module/app/models/reservation.rb?raw'
import client from '../../../examples/boundaries/designs/service/events/app/models/billing.rb?raw'
import two from '../../../examples/boundaries/links/two.rb?raw'
import outbox from '../../../examples/boundaries/links/outbox.rb?raw'
import boundaries from '../../../examples/boundaries/spec/boundaries_spec.rb?raw'

const { fence, joins, changes } = boundaryData
const missed = changes.find((c) => c.change === 'missed')!.examples.find((e) => !e.passed)!
const money = (n: number) => n.toLocaleString('ja-JP') + '円'

export function Boundaries({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [[design, change], setChange] = useState<[Design, Change]>(['scattered', 'amount'])
  const [[link, trouble], setLink] = useState<[Link, Trouble]>(['one', 'killed'])
  const [[plan, minutes], setPlan] = useState<[Plan, number]>(['sync', 60])
  const [known, setKnown] = useState<readonly Fact[]>([])
  return (
    <>
      <div className="server-panel" ref={panel} tabIndex={-1}>
        {tab === 0 ? (
          <ChangeLab design={design} change={change} select={(a, b) => setChange([a, b])} />
        ) : tab === 1 ? (
          <LinkLab link={link} trouble={trouble} select={(a, b) => setLink([a, b])} />
        ) : tab === 2 ? (
          <CostLab plan={plan} minutes={minutes} select={(a, b) => setPlan([a, b])} />
        ) : (
          <AdrLab known={known} select={setKnown} />
        )}
      </div>
      <Reading id="73" tab={tab}>
        <>
          <h2>決済をサービスに分けると変更しやすくなるか</h2>
          <p>
            写真クラブの要望が届いた週に、チームの1人から「決済の仕様変更が続いているので、決済を別のサービスに分けたい」という提案もありました。分けると何が変わるのかを、これから行う2つの仕様変更で調べます。
          </p>
          <p>
            1つ目は返金額の変更です。開始時刻の7日前までのキャンセルは500円、その後は半額の250円を返金します。2つ目は返金の記録で、返金を1件ずつ <code>refunds</code> テーブルに保存します。
          </p>
          {show('今のコードで返金額を変える', () => setChange(['scattered', 'amount']))}
          <p>
            今のコードでは予約のキャンセルとイベントの中止の両方が、<code>payments</code>{' '}
            を直接更新しています。主催者の画面に表示する合計と、返金のジョブも同じテーブルを参照しています。このうちイベントの中止だけを直し忘れると、テストの1つが次のように失敗しました。
          </p>
          <CodeBlock title={missed.name} lang="text" code={missed.message!.split('\n').slice(0, 2).join('\n')} />
          <p>1,000円を返金するのに、主催者の画面には合計0円と表示されます。例外は発生しないので、テストがなければ気づけません。</p>
          <h3>決済のコードを1つのモジュールに集める</h3>
          <p>
            決済のコードをRubyの <code>module Billing</code>{' '}
            に集め、外から呼び出せるメソッドを返金と集計の2つに決めました。アプリもデータベースも1つのままです。このように、1つのアプリの中をモジュールに分ける構成をモジュラーモノリスと呼びます。
          </p>
          <CodeBlock title="app/models/billing.rb" lang="rb" code={billing} />
          <p>
            決済のモデルは <code>app/models/billing/payment.rb</code> に移し、<code>Billing::Payment</code> という名前に変えました。
            <code>private_constant</code> は、この名前をモジュールの外で使えないようにする指定です。予約のコードは、決済のテーブルを更新する代わりに <code>Billing.refund</code>{' '}
            を呼び出します。
          </p>
          <CodeBlock title="app/models/reservation.rb（一部）" lang="rb" code={reservation} />
          {show('モジュールに分けて返金額を変える', () => setChange(['module', 'amount']))}
          <p>
            返金の割合は開催日で決まるので、予約のコードで計算します。返金額を保存するのは決済のコードです。両方を変更したので、直したファイルは今のコードと同じ5つでした。一方、返金を受け付ける処理は{' '}
            <code>Billing.refund</code> の1か所になったので、イベントの中止だけを直し忘れることはありません。
          </p>
          {show('返金を1件ずつ記録する', () => setChange(['module', 'log']))}
          <p>
            2つ目の仕様変更では、テーブルを追加したのに予約のコードは変わっていません。予約のコードは <code>Billing</code>{' '}
            の2つのメソッドを呼び出すだけで、<code>payments</code> の状態やカラムを参照していないからです。
          </p>
          <h3>別のサービスに分ける</h3>
          <p>
            決済を別のアプリにすると、<code>Billing</code> のメソッドは、決済サービスへHTTPリクエストを送る処理に変わります。
          </p>
          <CodeBlock title="予約アプリの app/models/billing.rb" lang="rb" code={client} />
          <p>
            1秒以内に接続できないとき、レスポンスが届かないとき、2xx以外のステータスコードが返ったときは、例外が発生します。<code>private_class_method</code> を付けた <code>post</code>{' '}
            は、モジュールの外から呼び出せません。
          </p>
          {show('別のサービスに分けて返金額を変える', () => setChange(['service', 'amount']))}
          <p>3つの構成で直したファイルの数を並べます。マイグレーションも1ファイルとして数えています。</p>
          <Rows label="仕様変更で直したファイルとデプロイの回数" columns={['構成', '返金額を半額にする', '返金を1件ずつ記録する']} rows={changeRows} />
          <p>
            予約と決済のどちらを直すかは、モジュールに分けた場合と同じです。返金の記録が決済の中だけで済んだのは、外から呼び出せるメソッドを決めたからで、サービスに分けたからではありません。
          </p>
          <p>
            サービスに分けると、返金額の変更ではデプロイの順番も決めることになります。予約アプリだけを先にデプロイすると、決済サービスは知らないパラメータ <code>rate</code>{' '}
            を無視し、エラーを返さずに{halfRefund('events')}円を返金しました。<code>rate</code>{' '}
            を省略しても動く決済サービスを先にデプロイし、その後に予約アプリをデプロイします。
          </p>
          <h3>モジュールの外から参照していないかをテストする</h3>
          <p>
            モジュールに集めても、後から別のコードが <code>payments</code> を直接参照すれば、直す場所はまた増えます。<code>private_constant</code>{' '}
            で防げるかを、3つの書き方で試しました。
          </p>
          <Rows
            label="モジュールの外から決済のデータを参照した結果"
            columns={['参照のしかた', 'コード', '結果']}
            rows={fence.tries.map((t) => [
              { constant: 'クラス名を直接書く', association: '関連付けに書く', sql: 'SQLに書く' }[t.name]!,
              t.code.split('; ')[0],
              t.name === 'constant' ? t.result : '参照できた',
            ])}
          />
          <p>関連付けとSQLからは参照できてしまいます。そこで、クラス名とテーブル名をコードから探すテストを追加します。</p>
          <CodeBlock title="spec/boundaries_spec.rb" lang="rb" code={extractRegion(boundaries, 'boundary')} />
          <p>
            <code>files</code> は、<code>app</code> の下にあるファイルから、Billingのファイルを除いた一覧です。1行ずつ読み、
            <code>payments</code> か <code>Payment</code> を含む行を集めます。今のコードでは8行が見つかって失敗し、モジュールに分けたコードでは成功しました。
          </p>
          <Hint>
            モジュールの数が増えたら、Shopifyが公開しているPackwerkというgemも使えます。ディレクトリごとに参照してよいモジュールを書いておくと、違反している定数の参照を見つけます。調べるのは定数だけなので、SQLに書いたテーブル名は対象になりません。
          </Hint>
          <Decision
            label="延滞料金の計算"
            hint="図書館の貸出アプリでは、返却の画面、督促メール、月末の集計が、延滞料金をそれぞれ計算しています。来月、料金の計算方法が変わります。どのように進めますか。"
            options={[
              [
                '計算を1つのモジュールに集めてから、計算方法を変える',
                '計算方法を直す場所は1か所になります。集めた後の金額が、今の3か所の計算結果と一致することを先に確認します。一致しない場合は、どれが正しいかを図書館に確認します。',
              ],
              [
                '料金を計算するサービスを作り、3か所からリクエストを送る',
                '計算方法を直す場所は1か所になりますが、料金のサービスが停止すると、返却の画面でも料金を表示できません。来月までに、監視とデプロイの手順も用意することになります。',
              ],
            ]}
          />
        </>
        <>
          <h2>キャンセルしたのに返金されない</h2>
          <p>
            今は予約と決済のデータが同じデータベースにあります。<code>transaction</code>{' '}
            で囲めば、予約のキャンセルと返金待ちへの変更は、両方ともコミットされるか、両方ともロールバックされるかのどちらかです。
          </p>
          {show('1つのデータベースで、途中で停止した場合を見る', () => setLink(['one', 'killed']))}
          <p>
            <code>COMMIT</code>{' '}
            の直前に予約アプリのプロセスを強制終了しました。予約も決済も変わっていないので、伊藤さんはもう一度キャンセルできます。決済のデータを別のデータベースやサービスに移すと、この動作が変わります。
          </p>
          <h3>2つのデータベースに保存する</h3>
          <p>
            Railsでは <code>connects_to</code> を書くと、モデルごとに接続するデータベースを選べます。<code>config/database.yml</code> に <code>billing</code>{' '}
            という接続先を追加し、決済のモデルだけを接続しました。
          </p>
          <CodeBlock title="app/models/billing_record.rb、app/models/payment.rb" lang="rb" code={extractRegion(two, 'record')} />
          <p>
            <code>abstract_class</code> を指定した <code>BillingRecord</code> はテーブルを持たず、接続先だけを決める親クラスです。キャンセルの処理では、2つのデータベースのトランザクションを入れ子にしました。
          </p>
          <CodeBlock title="app/models/reservation.rb（一部）" lang="rb" code={extractRegion(two, 'cancel')} />
          {show('2つのデータベースで、途中で停止した場合を見る', () => setLink(['two', 'killed']))}
          <p>
            <code>transaction</code> を入れ子にしても、<code>COMMIT</code>{' '}
            はデータベースごとに1回ずつ発行されます。2回の <code>COMMIT</code> の間で停止したので、伊藤さんの予約が残ったまま500円が返金されました。
          </p>
          <p>
            検索にも影響します。予約と決済を <code>JOIN</code> で結合すると、予約のデータベースに <code>payments</code> がないので、次のエラーになりました。
          </p>
          <CodeBlock title="JOINを含むSQLの結果" lang="text" code={joins.joined} />
          <p>
            同じMySQLサーバーにある間は、テーブル名の前にデータベース名を書けば結合できます。別のサーバーに移した後は結合できません。<code>through</code> を使う関連付けに <code>disable_joins: true</code>{' '}
            を付けると、Railsは検索を2回のSQLに分けます。
          </p>
          <CodeBlock title="app/models/reservation.rb、app/models/event.rb（一部）" lang="rb" code={extractRegion(two, 'joins')} />
          <p>イベントID 7の決済を検索すると、次の2回のSQLが発行されました。</p>
          <SqlList sql={joins.sql} />
          <p>
            決済の状態で並べ替えた名簿を20件ずつ表示するような検索は、1つのSQLでは書けなくなります。別のサーバーにあるテーブルには外部キーも付けられません。
          </p>
          <h3>決済サービスへ直接リクエストを送る</h3>
          <p>決済を別のサービスにした場合は、予約の変更をコミットした後にHTTPで返金を依頼します。</p>
          {show('決済サービスが停止しているときにキャンセルする', () => setLink(['http', 'down']))}
          <p>
            予約のキャンセルはコミットされ、返金の依頼だけが失敗しました。例外が発生するので、伊藤さんにはエラーの画面が表示されます。もう一度キャンセルしても、予約はすでにキャンセル済みなので{' '}
            <code>Reservation::Conflict</code> になり、返金の依頼は送られません。
          </p>
          <h3>依頼を保存して後から送信する</h3>
          <p>
            第44章のアウトボックスパターンを使います。予約のキャンセルと同じトランザクションで返金の依頼を保存し、決済サービスにはジョブから送信します。
          </p>
          <CodeBlock title="app/models/reservation.rb（一部）" lang="rb" code={extractRegion(outbox, 'cancel')} />
          <CodeBlock title="app/jobs/send_refund_requests_job.rb" lang="rb" code={extractRegion(outbox, 'job')} />
          {show('決済サービスが停止していても、キャンセルを受け付ける', () => setLink(['outbox', 'down']))}
          <p>
            決済サービスの停止中もキャンセルを受け付け、復旧した後に返金しました。同じ依頼を2回送っても、決済サービスは <code>paid</code>{' '}
            の行だけを更新するので、返金は1回です。
          </p>
          <p>
            ジョブが依頼を送信するまでは、予約がキャンセル済みなのに、決済は支払い済みのままです。このように、一時的な食い違いを許し、最終的に一致させる方式を結果整合性（eventual consistency）と呼びます。この方法を選ぶなら、食い違っている間の動作も決めておきます。
          </p>
          <Rows
            label="食い違っている間の動作"
            columns={['決めること', 'このアプリの場合']}
            rows={[
              ['参加者の画面の表示', '「キャンセル済み。返金の手続き中です」と表示する'],
              ['主催者の画面の返金の合計', '依頼を保存した件数から計算し、決済サービスの集計とは分けて表示する'],
              ['待てる時間', '依頼を保存してから10分'],
              ['10分を過ぎた場合', '送信していない依頼の件数を、オンコール担当に通知する'],
            ]}
          />
          <Decision
            label="退会と定期課金の停止"
            hint="動画配信サービスの退会画面です。退会を受け付けると、別の会社の課金サービスに定期課金の停止を依頼します。課金サービスが1時間止まっています。退会を受け付けますか。"
            options={[
              [
                '課金サービスが復旧するまで、退会を受け付けない',
                '退会したのに課金される人は出ません。一方、その1時間は誰も退会できません。退会の期限が当日までなら、期限を延ばす対応も必要です。',
              ],
              [
                '退会を受け付け、課金の停止は後から依頼する',
                '会員は待たずに退会できます。停止の依頼が次の課金日までに届かないと課金されるので、課金日の前日に、送信していない依頼がないかを調べます。',
              ],
            ]}
          />
        </>
        <>
          <h2>決済サービスが停止するとキャンセルもできない</h2>
          <p>構成ごとに、停止する時間とサーバーの料金がどう変わるかを見積もります。</p>
          {show('決済サービスに直接リクエストを送る場合', () => setPlan(['sync', 60]))}
          <p>
            キャンセルするには、予約アプリ、予約のデータベース、決済サービス、決済のデータベースの4つがすべて動いている必要があります。それぞれが28日間に60分ずつ、別の時間に停止すると、キャンセルできない時間は
            {estimate('sync', 60, 2).total}分です。
          </p>
          <p>
            第59章では、予約の申し込みの成功率を28日間で99.5%以上にすると決めました。キャンセルにも同じ目標を使うと、リクエストが一定の間隔で届く場合、停止してよい時間は約{Math.floor(allowed)}
            分です。直接リクエストを送る構成では、この目標を守れません。
          </p>
          {show('依頼を保存して、後から送る場合', () => setPlan(['outbox', 60]))}
          <p>
            キャンセルに必要なのは予約アプリと予約のデータベースだけなので、1つのアプリで動かす場合と同じ{estimate('outbox', 60, 2).total}
            分になりました。決済側が停止している間は、返金の依頼が届くのが遅れます。
          </p>
          <p>
            サーバーの料金は1か月{money(estimate('single', 60, 2).monthly)}から{money(estimate('outbox', 60, 2).monthly)}
            に増えます。料金のほかにも、デプロイの手順、監視とアラート、バックアップと復元の手順が2つ分になります。ローカル環境で返金を試すときも、2つのアプリを起動します。
          </p>
          <h3>写真クラブに要望の理由を聞く</h3>
          <p>
            写真クラブは「自分たちのデータは、ほかの団体と別のデータベースに保存してほしい」と希望しています。担当者に理由を聞くと、第72章のメールに別の団体の予約が混ざっていたので、自分たちの参加者の名前もほかの団体に見られたのではないかと心配していました。
          </p>
          {show('団体ごとにデータベースサーバーを分ける場合', () => setPlan(['clubs', 60]))}
          <p>
            サーバーを分けると、別の団体のデータベースが停止しても影響を受けません。写真クラブのデータだけをバックアップから復元することもできます。一方、団体の数だけマイグレーションを実行するので、途中で失敗すると、団体によってテーブルの構造が違う状態になります。すべての団体のイベントを並べる募集ページは、それぞれのデータベースを検索してから、Rubyで並べ替えることになります。
          </p>
          <p>次のような条件があれば、費用が増えても分ける理由になります。</p>
          <ul>
            <li>契約や法令で、保存する国やサーバーが決まっている</li>
            <li>契約が終わったら、その団体のデータを、バックアップも含めてすべて削除する必要がある</li>
            <li>1つの団体の処理が重く、ほかの団体の画面が遅くなっている</li>
          </ul>
          <p>
            写真クラブの場合はどれにも当てはまりませんでした。ただし、心配していたことは実際に起きていました。修正前のメールはすべての団体の予約を取得していたので、写真教室に申し込んだ森さんの名前も、星空クラブの担当者に届いていました。
          </p>
          <p>
            チームはその事実を伝え、第72章で直した4つの経路とテストの結果を見せて、同じことを防ぐ方法を説明しました。写真クラブが今の保存場所のままでよいと答えたので、データベースは分けないことにしました。
          </p>
          <Decision
            label="重い集計"
            hint="通販アプリの売上集計に、毎日12時から3分かかります。その間は注文の画面も遅くなります。集計だけを別のサービスに分ける案が出ました。どの方法から試しますか。"
            options={[
              [
                '集計のSQLを、参照用のレプリカで実行する',
                'アプリもテーブルも変えずに、集計の負荷を注文のデータベースから移せます。レプリカへの反映が遅れると、直前の注文が集計に入らないので、何分までの遅れを許すかを決めます。',
              ],
              [
                '集計のサービスを作り、注文のたびにデータを送る',
                '集計に合わせたテーブルを持てますが、注文のデータを2か所で管理することになります。注文の取り消しや送信の失敗も集計のサービスに反映し、毎日、件数と金額を照合します。',
              ],
            ]}
          />
        </>
        <>
          <h2>分けないと決めた理由を残す</h2>
          <p>
            決済もデータベースも、今は分けないことにしました。半年後に同じ提案が出たとき、今日の話し合いを覚えている人がいるとは限りません。設計の決定を、そのときの状況や理由と一緒に1件ずつ残す文書をADR（Architecture
            Decision Record）と呼びます。リポジトリの <code>docs/adr</code> に保存し、コードと同じようにプルリクエストでレビューします。
          </p>
          {show('今のチームの条件で書く', () => setKnown([]))}
          <p>
            「決定」だけでなく、採用しなかった案と理由、デメリットも書いています。返金額の変更で調べた結果のように、確認した事実を理由に書いておくと、後から読んだ人が同じ調査をせずに済みます。
          </p>
          {show('決済だけを担当するチームができた場合', () => setKnown(['team']))}
          <p>
            チームが分かれても、すぐにはサービスに分けません。決済のテーブルを直接参照しているコードが残っているからです。上のチェックを1つずつ増やし、「見直す条件」がどう変わるかを見てください。
          </p>
          {show('サービスに分ける条件がそろった場合', () => setKnown(['team', 'gathered', 'oncall']))}
          <p>
            「見直す条件」に書いたことが起きたら、もう一度比べ直して新しいADRを書きます。前のADRは書き換えず、新しいADRの番号を追記します。いつ、どの条件が変わったのかを追えるようにするためです。
          </p>
          <h3>分ける順番と戻す方法を決める</h3>
          <p>サービスに分けることになっても、一度にすべてを変えません。次の順番で進めます。</p>
          <Rows
            label="決済をサービスに分ける順番"
            columns={['段階', '変えること', '次へ進む条件', '戻す方法']}
            rows={[
              ['1', '決済のコードをBillingに集める', '参照を探すテストが成功し、決済の変更がBillingの中で済むことが増えた', '前のバージョンにロールバックする'],
              [
                '2',
                '予約と決済のJOINと外部キーをなくし、返金の依頼をジョブで送る',
                '同じデータベースのまま4週間動かし、依頼の遅れと未送信の件数が目標に収まる',
                '前のバージョンにロールバックする。データは移していない',
              ],
              ['3', '決済のデータを別のデータベースに移す', '件数と金額の合計が、移す前と一致する', '移した後に増えたデータを、元のデータベースに書き戻してから切り替える'],
              ['4', 'Billingのメソッドを、HTTPリクエストに変える', '決済サービスを停止する練習で、キャンセルを受け付けられる', '呼び出し先を、アプリの中のBillingに戻す'],
            ]}
          />
          <p>
            どの段階で終えても、アプリはそのまま使えます。段階2ではデータを移す前に、返金の遅れや、未送信の依頼を調べる手間を測れます。段階3から戻すには、移した後に増えたデータを書き戻す作業が必要です。
          </p>
          <p>
            中止する条件も始める前に決めます。例えば「段階2の4週間に、返金が遅いという問い合わせが3件以上あれば、段階1に戻す」と書きます。作業を始めてから決めると、それまでにかけた時間が惜しくなり、やめにくくなるからです。
          </p>
          <Decision
            label="途中で止まった分割"
            hint="予約アプリから通知を別のサービスに分ける作業が、段階3で半年止まっています。通知のデータは両方のデータベースに保存され、件数がときどき一致しません。担当者は別のプロジェクトに移りました。どうしますか。"
            options={[
              [
                '元のデータベースだけに保存する形へ戻す',
                '2か所に保存する処理と照合の作業がなくなります。戻す前に、新しいデータベースにしかない通知を調べて書き戻します。もう一度分けるときのために、止まった理由をADRに書きます。',
              ],
              [
                '新しい担当者を決め、移行を終わらせる',
                '分ける理由が今も残っているなら進めます。担当者、終える日、件数を一致させる方法を先に決めます。決まらない間は、一致しない状態が続きます。',
              ],
            ]}
          />
          <p>
            写真クラブへの説明が終わり、チームは決済のコードを <code>Billing</code>{' '}
            に集める作業から始めることにしました。予定を立てるために、使っているRailsのバージョンを調べると、8.1のセキュリティ修正は10月10日で終わることが分かりました。次の章ではRubyとRailsをどの順番でアップグレードするかを決めます。
          </p>
        </>
      </Reading>
    </>
  )
}
