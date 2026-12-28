import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { PatchView } from '../windows/parts'
import { failure, flagData, removalPatch, type Order, type Switch } from '../../labs/delivery/featureFlag'
import { AudienceLab, ReleaseLab, RemovalLab, StopLab, type AudienceView, type StopView } from './FeatureFlagLab'
import form from '../../../examples/feature_flag/app/app/views/reservations/new.html.erb?raw'
import controller from '../../../examples/feature_flag/app/app/controllers/reservations_controller.rb?raw'
import application from '../../../examples/feature_flag/app/app/controllers/application_controller.rb?raw'
import feature from '../../../examples/feature_flag/app/app/models/feature.rb?raw'
import job from '../../../examples/feature_flag/app/app/jobs/parking_guide_job.rb?raw'
import migration from '../../../examples/feature_flag/app/db/migrate/20270701000000_create_features.rb?raw'
import limits from '../../../examples/feature_flag/app/config/features.yml?raw'
import carSpec from '../../../examples/feature_flag/app/spec/car_visit_spec.rb?raw'
import limitSpec from '../../../examples/feature_flag/app/spec/features_spec.rb?raw'
import random from '../../../examples/feature_flag/before/rand/app/models/feature.rb?raw'
import cached from '../../../examples/feature_flag/before/stop/app/models/feature.rb?raw'
import audience from '../../../examples/feature_flag/audience.rb?raw'
import commands from '../../../examples/feature_flag/flipper_commands.rb?raw'
import leftovers from '../../../examples/feature_flag/leftovers.sql?raw'

export function FeatureFlag({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [way, setWay] = useState<Switch>('none')
  const [view, setView] = useState<AudienceView>({ method: 'rand', audience: '10', open: 1 })
  const [stop, setStop] = useState<StopView>({ scene: 'cache', code: 'before' })
  const [order, setOrder] = useState<Order>('row_first')
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <ReleaseLab way={way} select={setWay} />
        ) : tab === 1 ? (
          <AudienceLab view={view} select={setView} />
        ) : tab === 2 ? (
          <StopLab view={stop} select={setStop} />
        ) : (
          <RemovalLab order={order} select={setOrder} />
        )}
      </Panel>
      <Reading id="74" tab={tab}>
        <>
          <h2>主催者の確認を待たずにデプロイする</h2>
          <p>
            夜の天体観測会の主催者から、車で来る参加者に駐車場の地図をメールで送りたいと依頼がありました。申し込み画面に「車で来場する」のチェックボックスを追加し、チェックした人にメールを送ります。コードは完成しましたが、主催者が会場で地図を確認するのは来週です。
          </p>
          <p>
            来週までマージを待つとブランチが長く残り、第73章のように、コンフリクトとレビュー待ちが増えます。先にデプロイし、チェックボックスは主催者の確認が終わってから表示することにしました。
          </p>
          <p>
            実習はapp01〜app03の代わりに3つのPumaを起動し、1つずつ更新した記録です。「フラグなし」はチェックボックスをそのままデプロイした場合です。更新したサーバーから順に表示され、表示をやめるには前のバージョンへ戻すデプロイが必要でした。同じデプロイに入っていたほかの変更も、一緒に前のバージョンへ戻ります。
          </p>
          <h3>表示する条件を追加する</h3>
          <p>そこで、チェックボックスを表示する条件を追加します。</p>
          <CodeBlock title="app/views/reservations/new.html.erb" lang="erb" code={form.trim()} />
          <p>
            <code>feature?</code> はこの章で作るメソッドです。<code>true</code>{' '}
            を返したときだけ、チェックボックスを表示します。このように、デプロイした機能を使えるようにするかどうかを、コードを変えずに切り替える仕組みをフィーチャーフラグと呼びます。機能フラグやフィーチャートグルと呼ぶチームもあります。この章では使える状態をオン、使えない状態をオフと書きます。
          </p>
          <h3>フラグの値を保存する場所</h3>
          <p>
            <code>feature?</code> が読み取る値を、どこに保存するかを決めます。最初の候補は第21章で使った環境変数です。
          </p>
          {show('環境変数で切り替える', () => setWay('env'))}
          <p>
            公開するときに、設定ファイルの <code>FEATURE_CAR_VISIT</code> を <code>on</code>{' '}
            に変えました。環境変数はプロセスを起動するときに渡されるので、Pumaを再起動するまで画面は変わりません。1台ずつ再起動する間は、どのサーバーにつながるかによって、チェックボックスが表示されたりされなかったりします。止めるときも、同じように3台の再起動が必要です。
          </p>
          {show('DBのテーブルで切り替える', () => setWay('table'))}
          <p>
            フラグの値をDBに保存すると、1行のUPDATEで、3台とも次のリクエストから変わりました。デプロイも再起動もしていません。保存先のテーブルは次のマイグレーションで作ります。
          </p>
          <CodeBlock title="db/migrate/20270701000000_create_features.rb" lang="rb" code={migration.trim()} />
          <p>
            <code>name</code> はフラグの名前です。同じ名前の行を2つ作れないように、ユニークインデックスを付けました。
            <code>percentage</code>{' '}
            は公開する会員の割合で、0なら誰にも表示せず、100なら全員に表示します。<code>hosts</code>{' '}
            は次の節で使います。
          </p>
          <p>コントローラーではログインしている会員を渡してフラグの値を調べます。</p>
          <CodeBlock
            title="app/controllers/application_controller.rb（一部）"
            lang="rb"
            code={extractRegion(application, 'feature')}
          />
          <p>
            <code>Feature.enabled?</code> は <code>features</code>{' '}
            の行を検索するメソッドで、中身は次の節で説明します。<code>Hash.new</code>{' '}
            にブロックを渡すと、まだ値がないキーを参照したときだけ、ブロックが実行されます。<code>all</code>{' '}
            には作ったハッシュ、<code>key</code> には参照したキーが入ります。
          </p>
          <p>
            結果を <code>@features</code> に保存しておくので、1回のリクエストで <code>feature?</code>{' '}
            を何回呼び出しても、同じフラグを検索するのは1回だけです。表示の途中で値が変わり、画面の上と下で食い違うこともありません。ビューからも呼び出せるように、同じクラスに{' '}
            <code>helper_method :feature?</code> と書いています。
          </p>
          <h3>保存する場所の選び方</h3>
          <p>
            フラグの保存と判定を用意した、Flipperというgemもあります。環境変数、自分で作ったテーブル、Flipperを比べます。
          </p>
          <Rows
            label="フラグの値を保存する場所の比較"
            columns={['保存する場所', '反映されるまで', '一部の会員だけに公開', '選ぶ場面']}
            rows={[
              ['環境変数', '全部のサーバーの再起動が終わるまで', 'できない。全員が同じになる', '変える回数が少なく、全員に同じ値を使う設定'],
              ['自分で作ったテーブル', '次のリクエストから', 'できる。判定は自分で書く', 'フラグが数個で、公開する相手の決め方も少ない'],
              ['Flipper', '次のリクエストから', '割合、グループ、1人の会員を指定できる', 'フラグが増えた。切り替える画面も使いたい'],
            ]}
          />
          <p>
            ふだんはDBに保存します。公開した機能に問題があっても、デプロイや再起動を待たずに止められるからです。予約アプリのフラグはまだ1つなので、まずテーブルを自分で作って仕組みを確認し、次の節でFlipperと比べます。
          </p>
          <h3>フラグを付けない変更</h3>
          <p>
            フラグを1つ付けると、オンとオフの2通りの動作を、削除するまで両方とも正しく保つことになります。次の変更には付けません。
          </p>
          <ul>
            <li>文言の修正や不具合の修正。問題があれば、前のバージョンに戻します</li>
            <li>
              カラムの追加。<code>reservations.car_visit</code>{' '}
              はフラグがオフのときも必要です。第70章のように、カラムを使うコードより先に追加します
            </li>
            <li>「主催者だけが名簿を開ける」のように、ずっと続く条件。第14章の権限の判定としてコードに書きます</li>
          </ul>
          <Decision
            label="10月1日から税率が変わる"
            hint="経費申請のシステムでは、10月1日に使った経費から新しい税率で計算します。コードは9月中にデプロイします。税率をどう切り替えますか。"
            options={[
              [
                '10月1日の0時に、担当者がフラグをオンにする',
                '0時に操作する人が必要で、遅れた間は古い税率で計算されます。10月に入ってから9月の経費を申請した人にも、新しい税率が使われます。変更する日がまだ決まっていなければ、フラグが合います。',
                false,
              ],
              [
                '経費を使った日付から、税率を選ぶ',
                '9月にデプロイしても、9月の経費は古い税率、10月の経費は新しい税率で計算されます。切り替える操作はなく、後で削除するフラグも残りません。日付の境界は第15章のようにテストします。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>開き直すと、チェックボックスが消える</h2>
          <p>
            主催者が地図を確認したので、公開を始めます。全員に見せる前に、会員の1割で試すことにしました。担当者が最初に書いたのは、次のコードです。
          </p>
          <CodeBlock title="app/models/feature.rb（最初の案の一部）" lang="rb" code={extractRegion(random, 'rand')} />
          <p>
            <code>hosts?</code> の行は主催者だけに公開するときに使います。<code>rand(100)</code>{' '}
            は0から99までの整数を無作為に1つ返します。<code>percentage</code>{' '}
            が10なら、10通りの値のときだけ <code>true</code> になります。
          </p>
          <p>
            実習は会員100人が申し込み画面を5回ずつ開いた記録です。「画面を開いた回」を動かすと、チェックボックスを表示する会員が毎回変わります。伊藤さんに表示されたのは、1回目、3回目、5回目だけでした。
          </p>
          <p>
            <code>rand</code>{' '}
            は呼び出すたびに違う値を返すので、選ばれるのは会員の1割ではなく、開いた画面の1割です。伊藤さんが名前を空欄のまま申し込み、画面がもう一度表示されたときに、チェックボックスが消えていることもあります。
          </p>
          <h3>会員IDから計算する</h3>
          <p>同じ会員にいつも同じ結果を返すように、会員IDから計算します。</p>
          <CodeBlock title="app/models/feature.rb（一部）" lang="rb" code={extractRegion(feature, 'enabled')} />
          {show('会員IDから計算して、1割に公開する', () => setView({ method: 'member', audience: '10', open: 1 }))}
          <p>
            今度は5回とも同じ10人に表示しました。<code>Zlib.crc32</code>{' '}
            は文字列から整数を計算するメソッドです。同じ文字列なら、いつ、どのサーバーで計算しても同じ整数になります。100で割った余りは0から99のどれかなので、余りが{' '}
            <code>percentage</code> より小さい会員に表示します。
          </p>
          <Rows
            label="3人の計算の結果"
            columns={['会員', '計算する文字列', '100で割った余り', '10%', '50%', '全員']}
            rows={[
              ['森さん', 'car_visit-3', '2', '表示', '表示', '表示'],
              ['伊藤さん', 'car_visit-1', '34', '−', '表示', '表示'],
              ['青木さん', 'car_visit-2', '68', '−', '−', '表示'],
            ]}
          />
          {show('公開する相手を50%に増やす', () => setView({ method: 'member', audience: '50', open: 1 }))}
          <p>
            割合を増やしても、会員ごとの余りは変わりません。10%のときに表示した会員は50%でも表示されたままです。実習ではその10人を線で囲んでいます。「決め方」を{' '}
            <code>rand</code> に変えると、囲んだ会員の一部が外れます。
          </p>
          <p>
            <code>enabled?</code> の <code>{'&.'}</code> は、行がなければ <code>nil</code> を返します。最後の{' '}
            <code>|| false</code> で、行がないフラグをオフにしています。
          </p>
          <h3>フラグの名前を加えて計算する</h3>
          <p>
            会員IDだけで計算すると、どのフラグでも、最初の1割は同じ10人になります。新しい機能に問題があるたびに、同じ会員が影響を受けます。2つの機能を同時に公開すると、その10人に起きた問題がどちらの機能によるものかも分かりません。
          </p>
          <p>
            <code>car_visit-3</code> のようにフラグの名前を加えると、フラグごとに違う会員が選ばれます。別のフラグ{' '}
            <code>seat_map</code> を10%にすると11人が選ばれ、<code>car_visit</code>{' '}
            の10人と重なったのは会員ID 45の1人だけでした。会員が100人ほどだと、割合どおりの人数にならないこともあります。
          </p>
          <h3>主催者、1割、全員の順に広げる</h3>
          <p>
            1割の会員に見せる前に、問題があったときに直接連絡できる主催者だけに公開します。<code>hosts</code> を <code>true</code>{' '}
            にすると、割合が0でも、主催者にだけ表示します。
          </p>
          {show('主催者だけに公開する', () => setView({ method: 'member', audience: 'hosts', open: 1 }))}
          <p>
            主催者は本番の画面から申し込み、自分に届いたメールの地図を確認できます。第71章では、サーバーを1台更新するたびに次へ進む条件を調べました。フラグを使うと、同じことを会員の割合で行えます。条件は公開する前に決めておきます。
          </p>
          <Rows
            label="公開する相手を広げる条件の例"
            columns={['公開する相手', '続ける期間', '次へ進む条件', '止める条件']}
            rows={[
              ['主催者', '1日', '主催者がメールを読み、地図と文面を承認した', '地図か文面に誤りがある'],
              ['会員の10%', '3日', 'メールがすべて届き、申し込みを途中でやめた人の割合が、ほかの会員と変わらない', '申し込みのエラーか、送信に失敗したメールが増えた'],
              ['全員', '2週間', '問い合わせがなければ、フラグを削除する', '会員の10%のときと同じ'],
            ]}
          />
          <p>
            公開した会員とほかの会員を比べられるように、申し込みのログには、フラグがオンだったかどうかも出力しておきます。どちらの案にするかを決めるために、会員を分けて結果を比べることを、A/Bテストと呼びます。その場合は比べる値と期間を、始める前に決めておきます。
          </p>
          <h3>「私の画面には表示されない」と聞かれたら</h3>
          <p>
            一部の会員だけに公開している間は、「友人の画面にあるチェックボックスが、私の画面にはない」という問い合わせが届きます。会員IDで結果が決まるので、本番のサーバーで調べられます。
          </p>
          <Shell
            title="app01で、アプリのディレクトリに移動して実行する"
            code="bin/rails runner 'puts Feature.enabled?(:car_visit, Account.find(2))'"
          />
          <p>
            会員ID 2の青木さんなら、10%の間は <code>false</code> と表示されます。不具合ではなく、まだ公開していないと答えられます。
          </p>
          <p>
            募集ページのように、ログインしていない人も開く画面では <code>account</code> が <code>nil</code>{' '}
            になります。会員IDがないので、<code>enabled_for?</code>{' '}
            の最初の行で、全員に公開しているときだけオンにしています。この行がないと、<code>account.id</code>{' '}
            で例外が発生してページを開けません。
          </p>
          <p>
            ログインしていない人にも割合を決めて公開するときは、初めて開いたときに無作為なIDを作ってCookieに保存し、会員IDの代わりに使います。別のブラウザで開くと、違う結果になることがあります。
          </p>
          <h3>Flipperで同じ公開をする</h3>
          <p>
            Flipperはフィーチャーフラグの保存、判定、変更をまとめたgemです。Gemfileに <code>flipper-active_record</code>{' '}
            を追加し、<code>bin/rails generate flipper:setup</code>{' '}
            を実行すると、フラグの値を保存するテーブルのマイグレーションが作られます。主催者だけに公開するには、先にグループの条件を登録します。
          </p>
          <CodeBlock title="config/initializers/flipper.rb" lang="rb" code={extractRegion(audience, 'hosts')} />
          <p>値の確認と変更は、次のメソッドで行います。</p>
          <CodeBlock title="Railsコンソール" lang="rb" code={commands.trim()} />
          {show('Flipperで1割に公開する', () => setView({ method: 'flipper', audience: '10', open: 1 }))}
          <p>
            5回とも同じ8人に表示しました。Flipperもフラグの名前と会員から整数を計算しますが、計算する文字列が違うので、選ばれる会員は変わります。森さんは8人に入らず、3つ目のコマンドは <code>false</code>{' '}
            を返しました。最後の <code>Flipper.disable</code> は割合とグループの両方を取り消します。
          </p>
          <p>
            割合を指定するメソッドは2つあります。画面の公開には会員ごとに決まる <code>enable_percentage_of_actors</code>{' '}
            を使います。<code>enable_percentage_of_time</code> は <code>rand</code>{' '}
            で決めるので、開くたびに表示が変わります。
          </p>
          <p>
            RailsのアプリでFlipperを使うと、フラグの値はリクエストの最初にまとめて読み取られ、終わるまで変わりません。フラグを切り替える画面はFlipper UIという別のgemで追加できます。誰でも開ける状態だと、公開前の機能をオンにされるので、管理者だけが開けるように権限を確認します。
          </p>
          <Decision
            label="診察の順番の計算を変える"
            hint="病院の受付システムで、診察の順番の計算方法を変えます。患者は診療科ごとに、画面に表示された番号の順に呼ばれます。全体に使う前に一部で試すとき、どこから始めますか。"
            options={[
              [
                '1つの診療科で、新しい計算を使う',
                '同じ列に並ぶ患者の番号は、全員同じ方法で計算されます。診療科によって患者の数も診察の長さも違うので、結果はほかの診療科ではなく、同じ診療科の前の週と比べます。',
                true,
              ],
              [
                '患者の1割で、新しい計算を使う',
                '同じ待合室に、2つの計算方法で番号を受け取った患者が混ざります。後から来た人が先に呼ばれても、どちらの計算が原因かを調べにくくなります。待ち時間の表示の色のように、ほかの患者に影響しない変更なら、患者の割合で分けられます。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>止めたのに、チェックボックスが残っている</h2>
          <p>
            会員の1割に公開した翌日、地図に載せた道が工事で通れなくなったと連絡がありました。担当者はすぐに <code>percentage</code>{' '}
            を0にしました。ところが、1分近くチェックボックスを表示し続けたサーバーがありました。
          </p>
          <p>
            実習の「フラグのキャッシュ」に、止めてから表示が消えるまでの秒数を並べています。原因はSQLを減らすために加えていたキャッシュです。
          </p>
          <CodeBlock title="app/models/feature.rb（直す前の一部）" lang="rb" code={extractRegion(cached, 'cached')} />
          <p>
            <code>Rails.cache.fetch</code> は、その名前の値がキャッシュにあれば返し、なければブロックを実行して戻り値を保存します。保存しておく時間は{' '}
            <code>expires_in</code>{' '}
            で決めます。この例ではサーバーごとのメモリに保存しました。値を読み取った時刻が違うので、消えるまでの時間も15秒から55秒まで違います。Redisに保存して3台で共有すれば、変わる時刻はそろいますが、最大で1分遅れることは同じです。キャッシュは第82章で詳しく扱います。
          </p>
          {show('キャッシュを外す', () => setStop({ scene: 'cache', code: 'after' }))}
          <p>
            <code>feature?</code>{' '}
            が検索するのは、1回のリクエストで1行だけです。この量ならキャッシュは要りません。フラグとアクセスが増えてキャッシュするときは、止めてから何秒までなら残ってよいかを先に決め、
            <code>expires_in</code> をそれより短くします。
          </p>
          <h3>開いたままの画面から申し込む</h3>
          <p>フラグの値がすぐに変わっても、止める前に開いた画面は参加者のブラウザに残っています。</p>
          {show('止める前に開いた画面から申し込む', () => setStop({ scene: 'form', code: 'before' }))}
          <p>
            森さんはチェックを入れて申し込みましたが、<code>car_visit</code> は <code>false</code>{' '}
            で保存されました。直す前のコードは、フラグがオフなら <code>params.expect</code> で許可する項目から{' '}
            <code>car_visit</code>{' '}
            を外していました。完了画面にも説明がないので、森さんは地図が届くのを待ち続けます。
          </p>
          <p>そこで、申し込みを受け付けるときにもフラグを確認し、受け付けられないことを表示します。</p>
          <CodeBlock
            title="app/controllers/reservations_controller.rb（一部）"
            lang="rb"
            code={extractRegion(controller, 'create')}
          />
          {show('直した後のコードで申し込む', () => setStop({ scene: 'form', code: 'after' }))}
          <p>
            チェックの付いた申し込みが届いたら、予約を保存せずに、フォームをもう一度表示します。駐車場の案内がなければ申し込まない人もいるので、チェックを外して予約するかどうかは、森さんが選びます。
          </p>
          <p>
            フラグがオンなら、第47章の <code>BookingIntake</code> に追加した <code>car_visit:</code>{' '}
            の引数で、チェックの有無を予約と一緒に保存します。地図のメールは <code>perform_later</code>{' '}
            で直接エンキューしていますが、これはコードを短くするためです。本番のコードでは、第56章のように{' '}
            <code>outbound_messages</code> に保存し、エンキューの前にプロセスが終了しても送信が漏れないようにします。
          </p>
          <h3>止める前に受け付けた申し込み</h3>
          <p>
            止める前に受け付けた申し込みのジョブが、まだキューで順番を待っていることもあります。直す前の{' '}
            <code>ParkingGuideJob</code> には、次の行がありました。
          </p>
          <CodeBlock
            title="app/jobs/parking_guide_job.rb（直す前の1行）"
            lang="rb"
            code="return unless Feature.enabled?(:car_visit, reservation.account)"
          />
          {show('待っていたジョブを、止めた後に実行する', () => setStop({ scene: 'job', code: 'before' }))}
          <p>
            フラグがオフなので、ジョブは何も送らずに終わりました。エラーではないので、リトライも通知もありません。完了画面で「地図をメールで送ります」と案内した森さんには、何も届きません。
          </p>
          <CodeBlock title="app/jobs/parking_guide_job.rb（一部）" lang="rb" code={extractRegion(job, 'perform')} />
          {show('直した後のジョブを実行する', () => setStop({ scene: 'job', code: 'after' }))}
          <p>
            フラグを確認するのは、新しく受け付けるかどうかを決めるときだけにします。受け付けた後の処理はそのとき保存した予約の内容で決めます。完了画面も、フラグではなく{' '}
            <code>@reservation.car_visit?</code> で表示を変えます。
          </p>
          <p>
            今回は地図に誤りがあるので、待っているメールも、直すまで送りたくありません。受付と送信を別々に止められるように、送信用のフラグをもう1つ作ります。オフの間に始まったジョブはメールを送らずに{' '}
            <code>retry_job(wait: 10.minutes)</code>{' '}
            を呼び出します。同じジョブがキューに入り、10分後にもう一度実行されるので、地図を直してフラグをオンに戻せば、待っていたメールが送られます。
          </p>
          <h3>止めても元に戻らないもの</h3>
          <p>
            フラグをオフにすると、次のリクエストから前の動作になります。保存した <code>car_visit</code>{' '}
            と、送ったメールは元に戻りません。誤った地図を受け取った人を第72章のように調べ、訂正のメールを送ります。
          </p>
          <p>
            フラグを変えたことも記録します。<code>features</code> の <code>updated_at</code>{' '}
            から分かるのは、最後に変えた時刻だけです。変更した人、前の値、新しい値、理由を、デプロイの記録と同じ場所に書きます。エラーが増えた時刻と比べると、デプロイとフラグのどちらを変えた後に始まったかが分かります。
          </p>
          <Decision
            label="後払いの請求書に誤りが見つかった"
            hint="通販サイトの後払いで、請求書の金額に誤りが見つかりました。注文済みで、請求書をまだ送っていない注文が40件あります。注文画面の選択肢と、請求書を送るジョブの両方が、同じフラグを確認しています。最初に何をしますか。"
            depends="新しい注文が増える速さで決めます。1時間に数百件あるなら、40件の注文番号を記録してすぐにオフにします。数件なら、分けるコードをデプロイするまで待てます。"
            options={[
              [
                'フラグをすぐにオフにする',
                '新しい注文は増えません。一方、ジョブが何もせずに終わる作りなら、40件の請求書は送られないままになります。オフにする前に40件の注文番号を記録し、金額を直した後で、その注文だけジョブを実行します。',
                true,
              ],
              [
                '注文と請求のフラグを分けてからオフにする',
                '注文だけを止め、40件の請求書は金額を直してから送れます。ただし、分けるコードをデプロイするまで、誤った金額の注文が増えます。1時間に数件しか注文がないのか、数百件あるのかによって、待てる時間が変わります。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>公開していないのに、完了画面の表示が変わった</h2>
          <p>
            この機能を最初にデプロイした日、フラグはまだオフなのに、参加者から「完了画面の『車で来場する　いいえ』とは何ですか」と問い合わせがありました。申し込み画面には条件を付けましたが、完了画面には付け忘れていました。
          </p>
          <p>
            公開するまでは、全員がオフの動作を使います。オンの動作だけを確認していると、この付け忘れに気づきません。リクエストスペックで、オンとオフの両方をテストします。
          </p>
          <CodeBlock title="spec/car_visit_spec.rb" lang="rb" code={extractRegion(carSpec, 'spec')} />
          <p>
            <code>book</code> は申し込みを送信し、完了画面の文字を返すメソッドです。<code>follow_redirect!</code>{' '}
            でリダイレクト先の完了画面を開き、<code>at("main")</code> で選んだ <code>main</code>{' '}
            要素から文字だけを取り出します。ログインの代わりに、<code>X-Member</code>{' '}
            ヘッダーで会員IDを渡しています。
          </p>
          <p>
            <code>context</code> は条件ごとにテストをまとめる書き方です。<code>before</code> のブロックは、同じ{' '}
            <code>context</code> の中の各テストの前に実行されます。ここでフラグの行を作り、オンとオフを切り替えています。条件を付け忘れたコードで実行すると、オフのテストだけが失敗しました。
          </p>
          <Shell lang="txt" title="RSpecの出力（失敗したテスト）" code={failure(flagData.spec_leak)} />
          <h3>テストする組み合わせを選ぶ</h3>
          <p>
            フラグが1つ増えると、オンとオフの組み合わせは2倍になります。3個なら8通り、10個なら1,024通りです。全部はテストせず、次の2つを選びます。
          </p>
          <ul>
            <li>ほかのフラグを今の本番と同じ値にして、これから公開するフラグをオフにした状態</li>
            <li>ほかのフラグを今の本番と同じ値にして、これから公開するフラグをオンにした状態</li>
          </ul>
          <p>
            同じ申し込み画面を変えるフラグが2つあれば、両方をオンにしたテストも加えます。別々の画面を変えるフラグの組み合わせは、テストしません。
          </p>
          <h3>コードを更新してから、行を削除する</h3>
          <p>
            全員に公開して2週間がたち、問い合わせもありませんでした。このまま残すと、コードを読む人は、もう使わないオフの動作まで毎回確認することになります。フラグを確認するコードと、
            <code>features</code> の行を削除します。
          </p>
          <p>
            実習の「行を先に削除」はコードを更新する前に行を削除した記録です。行がないフラグはオフになるので、全員に公開していたチェックボックスが、3台とも消えました。
          </p>
          {show('コードを先に更新する', () => setOrder('code_first'))}
          <p>
            先に、フラグを確認しないバージョンをデプロイします。3台とも更新が終われば、<code>features</code>{' '}
            の行を読み取るサーバーはありません。行を削除するのは、前のバージョンへ戻す可能性がなくなった後です。第70章で、使わなくなったカラムを最後に削除したのと同じ順番です。
          </p>
          <PatchView patch={removalPatch} paths={{}} />
          <p>
            申し込み画面の条件と、オフのときに受け付けない処理を削除しました。フラグを確認しないので、オフのテストも削除します。オンのテストはフラグの行を作るコードだけを外して残します。
          </p>
          <h3>担当と期限を決めておく</h3>
          <p>削除を忘れないように、フラグを追加するPRで、担当と期限もファイルに書きます。</p>
          <CodeBlock title="config/features.yml" lang="yml" code={limits.trim()} />
          <CodeBlock title="spec/features_spec.rb" lang="rb" code={extractRegion(limitSpec, 'spec')} />
          <p>
            <code>YAML.load_file</code> はYAMLのファイルを読み込みます。日付も <code>Date</code>{' '}
            として読み込むために、<code>permitted_classes</code> で許可しています。<code>be {'<='}</code>{' '}
            は、今日の日付が期限以前であることを確認する書き方で、2つ目の引数は失敗したときのメッセージです。期限を過ぎた日に実行すると、「car_visit の期限（2027-08-31）を過ぎました。受付の担当が削除してください。」と表示されて失敗します。
          </p>
          <p>
            このテストをほかのテストと一緒に実行すると、期限の翌日から、関係のない変更のPRまで失敗します。急ぎの修正もマージできなくなります。第73章の必須のステータスチェックには含めません。<code>on: schedule</code>{' '}
            と書いた別のワークフローで1日1回実行し、失敗したら担当に通知します。
          </p>
          <h3>消し忘れたフラグを探す</h3>
          <p>期限を書いていない古いフラグはコードとDBの両方から探します。</p>
          <Shell
            title="リポジトリのディレクトリで、フラグを確認しているコードを探す"
            code="grep -rnE 'feature\?|Feature\.enabled\?' app lib"
          />
          <p>
            <code>-E</code> を付けると、正規表現で検索します。<code>\?</code> は <code>?</code>{' '}
            を、<code>\.</code> は <code>.</code> を、そのままの文字として検索する書き方です。
          </p>
          <CodeBlock title="全員に公開してから14日を過ぎたフラグ" lang="sql" code={leftovers.trim()} />
          <p>
            <code>NOW() - INTERVAL 14 DAY</code> は14日前の時刻です。<code>updated_at</code>{' '}
            は値を最後に変えた時刻なので、100%にしてから14日以上たったフラグが表示されます。名前をコードの検索結果と比べ、コードが残っているものは担当を決めて削除します。コードにもう出てこないフラグは、行を削除するだけで済みます。
          </p>
          <h3>削除しないフラグ</h3>
          <p>公開が終わっても残すものは、最初から別の種類として扱います。</p>
          <Rows
            label="フラグと設定の種類"
            columns={['種類', '例', '残す期間', '保存する場所']}
            rows={[
              ['公開を切り替えるフラグ', '車で来場する', '全員に公開してから2週間まで', 'featuresテーブル'],
              ['処理を止めるフラグ', '混雑したときに、募集ページの残席数の計算を止める', 'その機能がある間', 'featuresテーブル'],
              ['イベントごとの設定', 'キャンセル待ちを受け付ける（第102章）', 'その機能がある間', 'eventsテーブルのカラム'],
            ]}
          />
          <p>
            問題が起きたときに処理を止めるためのフラグを、キルスイッチと呼びます。使うのは年に数回なので、止めた後の画面がエラーになることに、必要になった日まで気づかないことがあります。残すなら、オフの状態のテストも続け、ステージングサーバーで実際に止めて確認する日を決めておきます。
          </p>
          <h3>使い終わったフラグの名前を再利用しない</h3>
          <p>
            2012年7月27日から、アメリカの証券会社Knight Capitalは、新しい注文の処理を8台のサーバーに順にデプロイしました。そのうち1台には、新しいコードがコピーされていませんでした。新しい処理は、2003年に使うのをやめた機能のフラグを再利用していました。8月1日に注文を受け付けると、古いコードが残っていた1台で、使わなくなっていた機能が動き出しました。約45分で数百万件の注文を出し、4億6000万ドルを超える損失になりました。
          </p>
          <p>
            同じ失敗を避けるために、予約アプリでは3つの手順を決めました。フラグを使い終わったら、コードも削除します。新しい機能には新しい名前を付けます。フラグをオンにする前に、全部のサーバーが新しいバージョンになったことを{' '}
            <code>X-Events-Release</code> ヘッダーで確認します。
          </p>
          <Decision
            label="用途の分からないフラグが14個ある"
            hint="社内の申請システムに、3年前からのフラグが14個残っています。11個は全員にオンで、3個は全員にオフです。オフの3個が何のためのものか、知っている人はいません。11個をどう削除しますか。"
            options={[
              [
                '1個ずつ、別々のPRで削除する',
                'レビューは11回になりますが、問題があれば、その1個だけを戻せます。確認する場所が1か所だけのフラグから始めると、手順にも慣れます。オフの3個は、履歴から追加した理由を調べ、使っていなければコードごと削除します。',
                true,
              ],
              [
                '11個を1つのPRでまとめて削除する',
                'レビューとデプロイは1回で終わります。削除した後に問題が見つかったときは、11個のどれが原因かを調べることになり、戻すときも11個が一緒に戻ります。',
                false,
              ],
            ]}
          />
          <p>
            コードのデプロイと公開を分けられましたが、サーバーを1台増やすたびに、Rubyとgemを手作業で用意する作業は残っています。次の章では、Rubyとgemをアプリと一緒にまとめ、どのサーバーでも同じ中身で動かします。
          </p>
        </>
      </Reading>
    </>
  )
}
