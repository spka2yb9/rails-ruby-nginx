import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { CostLab, EventLab, RoundLab, TraceLab, type RoundView } from './SpansLab'
import { DisplayLab, type DisplayView } from './DisplayLab'
import { displayData, kb, largestOf, sceneOf, seconds, type Opening, type Photo } from '../../labs/measure/display'
import {
  breakdown,
  completed,
  costs,
  lockSpan,
  markSpan,
  median,
  metrics,
  pickRounds,
  rosterAsk,
  sampledLines,
  slowBooking,
  spanData,
  spanOf,
  tookOf,
  type Measure,
  type Scope,
} from '../../labs/measure/spans'
import roster from '../../../examples/spans/roster.rb?raw'
import controllers from '../../../examples/spans/controllers.rb?raw'
import requestTrace from '../../../examples/spans/request_trace.rb?raw'
import sampler from '../../../examples/spans/sampler.rb?raw'
import shrink from '../../../examples/page_speed/shrink.sh?raw'
import photoTag from '../../../examples/page_speed/photo.erb?raw'
import photoModel from '../../../examples/page_speed/event.rb?raw'
import pageConf from '../../../examples/page_speed/nginx.conf?raw'

const ms = (v: number) => `${Math.round(v)}ミリ秒`
const count = (v: number) => v.toLocaleString('ja-JP')
const rails = breakdown('rails')
const own = breakdown('own')
const logged = [...completed(rosterAsk).matchAll(/(?:Views|ActiveRecord): ([\d.]+)/g)].reduce((n, m) => n + Number(m[1]), 0)
const sampled = sampledLines()
const tidyLine = Math.max(...sampled.lines.map((l) => l.count))
const [before, after] = pickRounds('change', '300', 30).map(median)
const { original, page, variant } = displayData.photo
const plain = sceneOf('size', 'first')
const packed = sceneOf('gzip', 'first')
const jump = sceneOf('small', 'next').button
const photoTagSized = '<%= image_tag "events/sky.webp", alt: "展望台から見た夜空", width: 1200, height: 900 %>'

export function Spans({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [id, setId] = useState(spanData.asks[0].id)
  const [scope, setScope] = useState<Scope>('whole')
  const [measure, setMeasure] = useState<Measure>('time')
  const [round, setRound] = useState<RoundView>({ pair: 'same', size: '300', times: 1 })
  const [display, setDisplay] = useState<DisplayView>({ photo: 'original', opening: 'first', step: 1 })
  const open = (photo: Photo, opening: Opening, step = 9) => () => setDisplay({ photo, opening, step })
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <TraceLab id={id} select={setId} />
        ) : tab === 1 ? (
          <EventLab scope={scope} select={setScope} />
        ) : tab === 2 ? (
          <CostLab measure={measure} select={setMeasure} />
        ) : tab === 3 ? (
          <RoundLab view={round} select={setRound} />
        ) : (
          <DisplayLab view={display} select={setDisplay} />
        )}
      </Panel>
      <Reading id="78" tab={tab}>
        <>
          <h2>同じ申し込みなのに、1件だけ{ms(tookOf(slowBooking))}かかった</h2>
          <p>
            第77章で見つけた写真教室の遅いリクエストは、もう詳しく調べられません。アクセスログから分かる時間は、リクエスト全体のレスポンスタイムだけだからです。次に遅いリクエストが出たときに原因を調べられるように、リクエストの中で実行した処理も記録することにしました。実習に表示しているのは、ローカル環境のRailsで7人が申し込み、最後に主催者が名簿を開いたときの記録です。
          </p>
          <p>
            一番上の表はメトリクスです。メトリクスとは、多くのリクエストを集計した数値を指します。申し込みのp50は{metrics[0][2]}なのに、p95は{metrics[0][3]}
            です。遅いリクエストがあることは分かっても、それがどのリクエストなのかは分かりません。
          </p>
          <h3>ログで遅いリクエストを探す</h3>
          <p>
            ログにはリクエストごとの情報が残ります。各行の先頭にある8桁の英数字は、第61章で扱ったリクエストIDです。303を返した7行が申し込みで、200を返した最後の行が名簿を開いたリクエストです。申し込みの7行を見比べると、{slowBooking} だけ時間がかかっています。
          </p>
          {show('時間がかかった申し込みを選ぶ', () => setId(slowBooking))}
          <p>
            発行したSQLはほかの申し込みと同じ8本です。それでも <code>ActiveRecord</code>{' '}
            の時間だけが長くなっています。ただし、8本のうちどれが遅かったのかは、このログからは分かりません。
          </p>
          <h3>トレースで処理の順番と時間を調べる</h3>
          <p>
            実習の一番下の図は、選んだリクエストの中で実行した処理を、開始した順に並べたものです。棒の左端が開始時刻、長さがかかった時間です。右の数字の単位はミリ秒です。
          </p>
          <p>
            「{lockSpan}」に{ms(spanOf(slowBooking, lockSpan))}
            かかっています。この記録では、名簿の取り込みを想定した別のトランザクションが先に同じイベントの行をロックしていました。このSQLをチューニングしても、待ち時間は短くなりません。待っている間に第42章の{' '}
            <code>sys.innodb_lock_waits</code>{' '}
            でロックを取得しているトランザクションを探し、なぜ長くかかっているのかを調べます。
          </p>
          <p>
            この図のように、1つのリクエストで実行した処理を、開始時刻、かかった時間、親子関係と一緒に記録したものをトレースと呼びます。トレースの中の一つひとつの処理をスパンと呼びます。
          </p>
          <p>
            インデントしたスパンは、すぐ上のスパンの中で実行された子のスパンです。「トランザクションの開始」がロックのスパンに入っているのは、Railsが最初のSQLを発行する直前まで{' '}
            <code>BEGIN</code> を遅らせるためです。親の時間には子の時間も含まれるので、両方を足すと二重に数えてしまいます。
          </p>
          <p>
            申し込みの図には、SQLのスパンが10本あります。ログの8本と合わないのは、Railsがログの本数に <code>BEGIN</code> と{' '}
            <code>COMMIT</code> を含めないためです。
          </p>
          <h3>名簿が遅い原因はSQLではなかった</h3>
          <p>続けて、主催者が名簿を開いたリクエストを調べます。</p>
          {show('名簿を開いたリクエストを選ぶ', () => setId(rosterAsk))}
          <p>
            SQLは4本とも数ミリ秒で終わっています。時間がかかったのは同姓同名の参加者を探すRubyの処理で、{ms(spanOf(rosterAsk, markSpan))}
            でした。「画面が遅い」と聞いてすぐにSQLだけを調べても、この原因は見つかりません。
          </p>
          <Rows
            label="メトリクス、ログ、トレースの使い分け"
            columns={['記録', '分かること', '分からないこと']}
            rows={[
              ['メトリクス', 'いつから、どの画面が、どのくらい遅くなったか', 'どのリクエストが遅いか'],
              ['ログ', '遅いリクエストのIDと、処理時間の大まかな内訳', '処理の順番と、一つひとつの処理にかかった時間'],
              ['トレース', 'リクエストの中で、どの処理にどのくらいかかったか', '記録していない処理とリクエスト'],
            ]}
          />
          <p>
            原因を調べるときは、この表の上から順に使います。トレースはデータ量が多いので、すべてを保存せず、遅いリクエストやエラーになったリクエストと、通常のリクエストの一部だけを残す方法があります。これをトレースのサンプリングと呼びます。
          </p>
          <Hint>
            この図に出ているのは、1つのRailsアプリの中の処理だけです。ほかのサービスを呼び出した先まで追跡するには、OpenTelemetryなどのツールを使います。呼び出すときにトレースのIDを{' '}
            <code>traceparent</code> ヘッダーで渡し、受け取った側のスパンも同じトレースに記録します。
          </Hint>
          <h3>最初に集めるメトリクス</h3>
          <p>
            メトリクスを集め始める前の値は、後から調べられません。まだ何も集めていないアプリでは次の4種類から始めます。GoogleのSREの資料ではこの4つをゴールデンシグナルと呼んでいます。
          </p>
          <Rows
            label="4種類のメトリクスと、予約サービスで集める値"
            columns={['種類', '分かること', '集める値']}
            rows={[
              ['レイテンシ', 'リクエストの処理にかかった時間', '画面ごとのp50とp95。エラーになったリクエストは分けて集計する'],
              ['トラフィック', '届いたリクエストの量', '1分間のリクエスト数と、申し込みの件数'],
              ['エラー', '失敗したリクエストの量', '500番台を返した件数と割合。ロードバランサーが返した分と、転送先のサーバーが返した分を分ける'],
              [
                'サチュレーション',
                '上限まで、どのくらい余裕があるか',
                'PumaのスレッドとDBコネクションが空くのを待った時間、Sidekiqのキューの待ち時間、メモリとディスクの使用率',
              ],
            ]}
          />
          <p>
            AWSのロードバランサー（ALB）を使っていれば、レイテンシ、トラフィック、エラーはCloudWatchに最初から記録されています。レイテンシは <code>TargetResponseTime</code>、トラフィックは{' '}
            <code>RequestCount</code>、エラーは <code>HTTPCode_ELB_5XX_Count</code>（ALBが返した分）と <code>HTTPCode_Target_5XX_Count</code>
            （転送先のサーバーが返した分）です。転送先のサーバーが返した分には、Railsの500のほかに、Nginxが返す502や504も入ります。画面ごとの値と申し込みの件数は分からないので、Railsのログから集計します。
          </p>
          <p>
            電話で知らせるのは、ユーザーに影響が出たことを表すレイテンシとエラーです。トラフィックは、ほかの値が変わった原因を調べるときに使います。サチュレーションは影響が出る前に増えるので、第90章のディスクの使用率のように、次の日に調べるためのタスクを作ります。ただし、数時間で上限に達する速さで増えているときは、電話で知らせます。
          </p>
          <h3>遅くなった原因が複数あるとき</h3>
          <p>
            「先週から全体に遅い」という連絡では、原因が1つとは限りません。メトリクスで遅くなり始めた日を調べ、その前後にあった変更を、日時の順に1つの表にまとめます。デプロイとマイグレーションのほかに、定期実行の追加、行数とアクセスの増加、AWSの設定の変更も書きます。
          </p>
          <p>
            次に、遅くなる前と後のトレースを比べ、増えた時間を処理ごとに分けます。前のトレースが残っていなければ、ログに出ているSQLとビューの時間を比べます。たとえば、募集ページの時間が400ミリ秒から900ミリ秒に延びていたとします。
          </p>
          <Rows
            label="増えた時間の内訳（計算の例）"
            columns={['処理', '前', '後', '増えた時間', '同じころの変更']}
            rows={[
              ['イベントを検索するSQL', '100ミリ秒', '300ミリ秒', '200ミリ秒', '検索条件を追加したデプロイ'],
              ['参加者数の集計', '150ミリ秒', '400ミリ秒', '250ミリ秒', '予約の行の増加'],
              ['残りの処理', '150ミリ秒', '200ミリ秒', '50ミリ秒', 'まだ分からない'],
            ]}
          />
          <p>
            検索条件を前のバージョンに戻しても、短くなるのは200ミリ秒です。戻すと使えなくなる機能と一緒に説明し、戻すかどうかを、その機能を依頼した人と決めます。修正は1つずつデプロイし、そのたびに同じ曜日と時間帯のメトリクスを比べます。まとめてデプロイすると、どの変更で速くなったのかが分かりません。
          </p>
          <Decision
            label="p95だけが悪化した出荷指示"
            hint="倉庫の出荷指示の画面で、p95だけが3秒に悪化しました。p50は0.2秒のままです。次に何を調べますか。"
            options={[
              [
                '実行回数が一番多いSQLのために、インデックスを追加する',
                'そのSQLは速いリクエストでも実行されています。0.2秒で終わるリクエストと3秒かかるリクエストの違いが分からないままなので、インデックスを追加しても3秒のリクエストが残ることがあります。',
                false,
              ],
              [
                '3秒かかったリクエストをログから選び、速いリクエストのトレースと比べる',
                '時間が延びたスパンが分かります。特定の倉庫だけで起きているのか、ほかの処理を待っているのかを、次に調べられます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>ログの内訳を足しても約0.45秒足りない</h2>
          <p>名簿を開いたリクエストのログを、もう一度見てみます。</p>
          <CodeBlock title="log/production.log" lang="txt" code={completed(rosterAsk).replace(' (', '\n  (')} />
          <p>
            <code>Views</code> と <code>ActiveRecord</code> を足しても約{ms(logged)}で、全体の{ms(rails.total)}には約
            {ms(Math.round(rails.total) - Math.round(logged))}足りません。<code>GC</code>{' '}
            は使われなくなったメモリをガベージコレクションで解放した時間です。ほかの処理の途中で実行されるので、これを足しても、足りない分の説明にはなりません。
          </p>
          <h3>Railsが発行する計測イベントを受け取る</h3>
          <p>
            RailsはSQLの実行やビューの描画の開始時と終了時に、名前の付いたイベントを発行します。この仕組みがActiveSupport::Notificationsです。第77章の <code>Rails.event</code> が起きたことを1件ずつ記録するのに対し、こちらは処理にかかった時間を測れます。Railsは <code>Completed</code>{' '}
            の行も、このイベントを受け取って出力しています。自分のコードで受け取る（サブスクライブする）と、SQL1本ごとの時間も分かります。募集しているイベントと区別するため、この章では計測イベントと呼びます。
          </p>
          {show('SQLとビューの計測イベントを加える', () => setScope('rails'))}
          <p>
            <code>sql.active_record</code> がSQL、<code>render_template.action_view</code>{' '}
            がビューの計測イベントです。どちらを加えても、内訳の分からない時間はほとんど減りません。残りの時間は、SQLとビュー以外の処理にかかっています。そこで、アクションの中で自分たちが書いたRubyの処理を調べます。
          </p>
          <h3>自分の処理にも計測イベントを追加する</h3>
          <p>
            計測したい処理を <code>instrument</code>{' '}
            メソッドのブロックに入れると、Railsと同じ仕組みで計測イベントを発行できます。次のコードの <code>RosterMarks</code>{' '}
            は、同姓同名の参加者を探すために自分たちで作ったクラスです。
          </p>
          <CodeBlock title="app/controllers/rosters_controller.rb" lang="rb" code={extractRegion(controllers, 'roster')} />
          {show('自分で追加した計測イベントも記録する', () => setScope('own'))}
          <p>
            <code>mark_names.roster</code> に{ms(own.parts.own)}
            かかっていました。名前は「処理.ライブラリ」の形にするのがRailsの慣例です。計測イベントをサブスクライブしている処理がなければ、ブロックを実行するだけで終わります。
          </p>
          <p>
            すべてのメソッドに追加する必要はありません。同姓同名のチェックや決済サービスへの問い合わせのように、業務の手順ごとに追加します。細かく分けすぎると記録が増え、計測のためのオーバーヘッドも大きくなります。
          </p>
          <h3>計測イベントからトレースを作る</h3>
          <p>
            最初の節のトレースは次のコードで記録しました。計測イベントが始まった時点で、まだ終わっていないスパンがあれば、それを親にします。
          </p>
          <CodeBlock title="lib/request_trace.rb" lang="rb" code={extractRegion(requestTrace, 'trace')} />
          <p>
            <code>subscribed</code>{' '}
            はブロックを実行している間だけ計測イベントをサブスクライブするメソッドです。渡したオブジェクトに <code>start</code> と <code>finish</code>{' '}
            があれば、計測イベントの開始時と終了時にそれぞれ呼び出されます。ただし、ほかのスレッドで発生したものも届きます。この記録を取る準備をしているときも、別のスレッドで実行した <code>COMMIT</code>{' '}
            が申し込みのトレースに混ざりました。そこで、計測を始めたスレッドの計測イベントだけを残しています。
          </p>
          <p>
            本番環境ではこのコードを自作せず、計測用のgemや、New RelicやDatadogなどのAPM（アプリケーションの性能を監視するサービス）を使うのが一般的です。ローカル環境では、rack-mini-profilerというgemを追加すると、開いた画面の隅に処理時間とSQLの本数が表示されます。その場合も自分の処理に計測イベントを追加する作業は必要です。
          </p>
          <Hint>
            計測イベントにはSQLの文も含まれています。検索条件に氏名やメールアドレスが入ることがあるので、外部のAPMに送る前に、値をマスクする設定になっているかを確認します。
          </Hint>
          <Decision
            label="表示に2秒かかる返却画面"
            hint="図書館の返却画面は表示に2秒かかります。ログではSQLが0.1秒、ビューが0.1秒でした。次に何をしますか。"
            options={[
              [
                'SQLをチューニングする',
                'SQLの時間を0にしても、内訳の分からない1.8秒は残ります。',
                false,
              ],
              [
                'アクションの中の手順ごとに計測イベントを追加する',
                '延滞の計算、予約した人への通知など、手順ごとの時間が分かります。1.8秒を使っている手順を特定してから修正します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>どちらも約0.4秒かかるのに、原因が違う</h2>
          <p>
            行ロックを待つ処理と、同姓同名の参加者を探す処理は、どちらも終わるまでに0.4秒ほどかかりました。実習のグラフではその時間を、CPU時間と待ち時間に分けています。CPU時間は、CPUがその処理を実行していた時間です。3本目の「先に件数を集計する」は、この節の最後で説明する修正後の処理です。
          </p>
          <p>
            行ロックを待つ処理のCPU時間は、{ms(costs.lock.wall)}のうち{costs.lock.cpu}
            ミリ秒だけです。残りはMySQLのレスポンスを待っていました。待っている間は同じワーカーのほかのスレッドが動けます。
          </p>
          <p>
            総当たりで比較する処理は、時間のほとんどがCPU時間です。第64章で見たように、1つのワーカーの中でRubyのコードを同時に実行できるスレッドは1つだけです。同じワーカーが処理しているほかのリクエストも、この処理のために遅くなります。スレッドを増やしても解決しません。
          </p>
          <h3>経過時間とCPU時間を計測する</h3>
          <p>
            経過時間は <code>Process.clock_gettime(Process::CLOCK_MONOTONIC)</code>{' '}
            で計測します。処理の前後で呼び出し、値の差を取ると、かかった秒数になります。<code>Time.now</code>{' '}
            が返すのはシステムの時刻なので、時刻合わせが行われると、値が進んだり戻ったりすることがあります。
          </p>
          <p>
            CPU時間を計測するときは <code>Process::CLOCK_THREAD_CPUTIME_ID</code>{' '}
            を渡します。この値は、呼び出したスレッドがCPUを使った分だけ増えます。
          </p>
          <h3>割り当てたオブジェクトを数える</h3>
          <p>メモリの使い方も処理の前後の差で調べられます。</p>
          {show('割り当てたオブジェクトの数を比べる', () => setMeasure('objects'))}
          <p>
            <code>GC.stat(:total_allocated_objects)</code>{' '}
            は、Rubyが起動してから割り当てたオブジェクトの累計です。前後の差を取ると、総当たりで比較する処理は{count(costs.pairwise.objects)}
            個のオブジェクトを割り当てていました。300人それぞれを、ほかの299人と比べるので、比較は約9万回になります。比較のたびに両方の名前を正規化（全角と半角などの表記をそろえること）し、新しい文字列を作っていたからです。
          </p>
          <p>
            割り当てが多いと、GCの回数と時間が増えます。一方、処理の後にGCを実行すると、残ったオブジェクトは{costs.pairwise.kept}
            個だけでした。こちらは <code>ObjectSpace.count_objects</code>{' '}
            で数えています。割り当てた数が多くても、残らなければ、メモリ使用量が増え続ける原因にはなりません。Pumaのメモリ使用量が増え続けるときは、残ったオブジェクトを調べます。
          </p>
          <h3>実行中の行をサンプリングする</h3>
          <p>
            最後に、時間を使っている行を特定します。別のスレッドから短い間隔で「今、何行目を実行しているか」を調べ、行ごとに集計しました。
          </p>
          {show('実行中の行を集計する', () => setMeasure('lines'))}
          <p>
            {sampled.total}回のうち{tidyLine}
            回で、名前を正規化する行を実行していました。時間のかかる行ほど、調べたときに実行中である回数が多くなります。このように一定の間隔で状態を記録する方法もサンプリングと呼びます。処理のどこで時間やメモリを使っているかを調べるツールがプロファイラーです。
          </p>
          <CodeBlock title="lib/sampler.rb" lang="rb" code={extractRegion(sampler, 'sampler')} />
          <p>
            これは仕組みを理解するための小さなコードです。実際の調査ではstackprofなどのgemを使います。stackprofもサンプリングで動くプロファイラーで、経過時間、CPU時間、オブジェクトの割り当てのどれを基準にサンプリングするかを選べます。オブジェクトを割り当てた行と、残ったオブジェクトを作った行は、第65章で使ったmemory_profilerで一覧にできます。この章ではどちらも実行していません。
          </p>
          <h3>正規化する回数を減らす</h3>
          <p>
            正規化は1回だけなら短い時間で終わります。遅いのは約18万回も実行しているからです。先に全員の名前を1回ずつ正規化し、同じ名前が何人いるかを集計するように修正しました。
          </p>
          <CodeBlock title="app/models/roster_marks.rb" lang="rb" code={extractRegion(roster, 'tallied')} />
          <p>
            同姓同名と判定した人数は、修正前と同じ{spanData.marked}人です。処理時間は{costs.tallied.wall}
            ミリ秒、割り当てたオブジェクトは{count(costs.tallied.objects)}個に減りました。
          </p>
          <Decision
            label="表示に3秒かかる請求書の一覧"
            hint="通販サイトの請求書の一覧は表示に3秒かかります。計測すると、CPU時間は0.1秒でした。何を調べますか。"
            options={[
              [
                'プロファイラーで、CPU時間を使っている行を探す',
                'CPU時間の0.1秒については、内訳が分かります。残りの2.9秒はCPUを使っていないので、この方法では原因が分かりません。',
                false,
              ],
              [
                '何を待っていたかを、SQLや外部への通信のスパンで調べる',
                'SQLの実行、行ロック、外部のAPI、コネクションプールなど、何を待っていたかが分かります。待っていたものによって、修正の方法も変わります。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>同じ処理を計測しても、時間は毎回変わる</h2>
          <p>
            修正の効果を確認するために、処理時間を計測して比べます。その前に、まったく同じ処理を2組に分けて計測してみました。実習の図のAとBは、どちらも修正後のコードです。1回だけ計測すると、Aのほうが少し速いように見えます。
          </p>
          <p>
            「計測回数」のスライダーを右に動かしてください。5回ではAの中央値が10%短く、9回ではBの中央値のほうが短くなります。中央値は短い順に並べたときの真ん中の値です。
          </p>
          {show('同じ処理を30回ずつ比べる', () => setRound({ pair: 'same', size: '300', times: 30 }))}
          <p>
            30回計測すると差は2%になりましたが、0にはなりません。修正前と修正後の差が数%しかなければ、処理が速くなったのか、計測のばらつきなのかを区別できません。
          </p>
          <h3>修正前と修正後を比べる</h3>
          <p>同じ方法で、修正前と修正後を30回ずつ計測しました。</p>
          {show('修正前と修正後を比べる', () => setRound({ pair: 'change', size: '300', times: 30 }))}
          <p>
            中央値は、修正前が{ms(before)}、修正後が{after.toFixed(2)}
            ミリ秒です。修正前の点と修正後の点は重なっていません。これだけ差があれば、計測のばらつきでは説明できません。
          </p>
          <h3>30人の名簿では差が小さい</h3>
          <p>開発環境のデータは、本番環境より少ないことがよくあります。</p>
          {show('30人の名簿で比べる', () => setRound({ pair: 'change', size: '30', times: 30 }))}
          <p>
            修正前のコードも2.5ミリ秒ほどで終わりました。人数が10分の1になると、総当たりで比較する回数は約100分の1になるからです。この時間なら、開発中に画面を開いても遅いとは気づきません。計測するときは本番環境で見込む件数のデータを用意します。本番環境からコピーするなら、第17章のように名前やメールアドレスを架空の値に変えてからにします。
          </p>
          <h3>最初の1回だけ遅い</h3>
          <p>Rubyを起動した直後に、修正後の処理を5回続けて計測しました。</p>
          <Rows
            label="Rubyを起動した直後の5回"
            columns={['1回目', '2回目', '3回目', '4回目', '5回目']}
            rows={[spanData.first.map((v) => v.toFixed(2) + 'ミリ秒')]}
          />
          <p>
            1回目には正規化に使う変換データをファイルから読み込む時間が含まれています。デプロイの直後に名簿を最初に開いた人は、この時間も待つことになります。ふだんの処理時間を知りたいときは、1回目を分けて記録します。
          </p>
          <h3>計測の条件をそろえる</h3>
          <p>計測した時間だけを書いても、ほかの人は同じ結果を再現できません。次の条件をそろえ、結果と一緒に記録します。</p>
          <Rows
            label="結果と一緒に記録する条件"
            columns={['条件', 'そろえ方']}
            rows={[
              ['データの件数', '本番環境で見込む人数と、データの偏りに合わせる'],
              ['実行環境', 'productionで実行する。developmentは、コードの再読み込みや詳細なログの出力にも時間を使う'],
              ['RubyとYJIT', 'バージョンと、YJITを有効にするかどうかを本番環境に合わせる'],
              ['ほかのプロセス', '同じマシンで動いている重い処理を止める。止められなければ、そのことを書く'],
              ['実行する順番', '修正前と修正後を交互に計測し、途中で変わった条件が片方だけに影響しないようにする'],
            ]}
          />
          <p>
            YJITは実行中のRubyのコードを機械語に変換して高速化するJITコンパイラです。Rails 8.1のデフォルトの設定ではproductionで有効になり、developmentとtestでは無効です。この章の記録はYJITを有効にして取りました。
          </p>
          <p>
            デフォルトで有効になるのはRails 7.2からで、Ruby 3.3以降が必要です。7.1までのアプリで使うときは、環境変数の{' '}
            <code>RUBY_YJIT_ENABLE</code> を <code>1</code>{' '}
            にしてPumaを起動します。機械語を保存する分だけメモリの使用量が増えるので、処理時間とメモリの両方を前後で比べてください。
          </p>
          <p>
            YJITの次の世代として開発されているZJITは、Ruby 4.1から本番環境で使えるようになりました。YJITより速くなるかどうかは、アプリによって違います。Rubyを4.1に更新したら両方で計測し、速いほうを使います。
          </p>
          <Hint>
            この章の時間はほかの作業も動いている1台のPCで計測したものです。同じ条件で計測した2つの処理を比べるためには使えますが、本番環境の処理時間は予測できません。
          </Hint>
          <Decision
            label="「5%速くなった」という報告"
            hint="会議室の予約システムで、空き室の検索を修正しました。修正前と修正後を1回ずつ計測すると、修正後のほうが5%短くなりました。どう報告しますか。"
            options={[
              [
                '「5%速くなった」と報告し、デプロイを依頼する',
                '同じコードをもう一度計測しても、5%くらい変わることがあります。デプロイしても速くならず、コードだけが複雑になるおそれがあります。',
                false,
              ],
              [
                '同じコードどうしの差も計測し、交互に30回ずつ比べてから報告する',
                '修正前後の差が計測のばらつきより大きいかどうかが分かります。同じくらいなら「差は確認できなかった」と報告し、コードが読みにくくなる変更は取り下げます。',
                true,
              ],
            ]}
          />
          <p>
            名簿を開く時間は短くなりました。ここまで計測したのは、サーバーの中の処理です。次の節ではレスポンスを受け取った後のブラウザで、画面が表示されるまでの時間を測ります。
          </p>
        </>
        <>
          <h2>サーバーはすぐに返したのに、写真の表示に{Math.round(largestOf('original', 'first') / 1000)}秒かかった</h2>
          <p>
            夜の天体観測会の募集ページに、主催者からメールで届いた写真を載せました。すると「写真がなかなか表示されない」という問い合わせが届きました。Railsのログを見ると、募集ページの処理は1ミリ秒もかからずに終わっています。
          </p>
          <CodeBlock title="log/production.log（募集ページを開いたときの行）" lang="txt" code={displayData.log} />
          <p>
            ログに残る時間は、Railsがレスポンスを作り終えるまでの時間です。ブラウザはHTMLを受け取ると、そこに書かれたCSSと写真もリクエストし、受信しながら画面に表示します。実習では混んだ電車の中で使うスマートフォンを想定して通信を遅くし、画面が変わった時刻を記録しました。
          </p>
          {show('元の写真のまま開いた結果を見る', open('original', 'first', 1))}
          <p>
            文字は{seconds(sceneOf('original', 'first').button[0][0])}後に表示されました。写真の表示が終わったのは{seconds(largestOf('original', 'first'))}後です。元の写真は{count(original.width)}×{count(original.height)}ピクセルで、大きさは{(original.bytes / 1e6).toFixed(1)}MBあります。待ち時間のほとんどはこの写真の受信にかかっていました。
          </p>
          <h3>表示の速さを3つの指標で確認する</h3>
          <p>ブラウザでの表示を測る指標として、GoogleがCore Web Vitalsという3つの値を公開しています。</p>
          <Rows
            label="Core Web Vitalsの指標と目安"
            columns={['指標', '測る内容', '良好とされる値']}
            rows={[
              ['LCP（Largest Contentful Paint）', '画面の中で一番大きい画像や文章が表示されるまでの時間', '2.5秒以内'],
              ['INP（Interaction to Next Paint）', 'ボタンを押すなどの操作をしてから、画面が変わるまでの時間', '200ミリ秒以内'],
              ['CLS（Cumulative Layout Shift）', '表示された文字やボタンの位置が、後からずれた度合い', '0.1以下'],
            ]}
          />
          <p>
            目安は、実際のユーザーが開いた回数の75%以上でこの値に収まることです。写真を載せると、LCPとCLSが変わります。INPはJavaScriptの処理が長いときに大きくなる指標です。
          </p>
          <h3>表示する大きさまで写真を縮小する</h3>
          <p>
            このスマートフォンでは写真を幅358ピクセルで表示しています。画面の1ピクセルを縦横3個ずつの点で表示する機種なので、横に1,074個の点があれば足ります。開発用のPCで横{count(page.width)}ピクセルに縮小し、WebPという形式で保存しました。
          </p>
          <Shell title="写真を縮小する（libvipsのコマンド）" code={shrink} />
          <p>
            <code>strip</code>{' '}
            は写真に記録された撮影日時や緯度、経度を取り除く指定です。スマートフォンの写真には撮影した場所が残っていることがあります。自宅で撮った写真をそのまま公開すると、住所を知られるおそれがあります。
          </p>
          {show('縮小した写真に変える', open('small', 'first'))}
          <p>
            写真は{(original.bytes / 1e6).toFixed(1)}MBから{kb(page.bytes)}になり、LCPも{seconds(largestOf('small', 'first'))}に縮まりました。
          </p>
          <h3>幅と高さを書いて、画面のずれを防ぐ</h3>
          <p>
            別のイベントのページから移動した場合は、CSSがすでにブラウザに保存されています。CSSを待たずに表示できるので、写真が届くより先に文字が表示されます。
          </p>
          {show('別のページから移動した直後を見る', open('small', 'next', 1))}
          <p>
            「申し込む」は上から{jump[0][1]}ピクセルの位置に表示されました。「次へ」を押すと、{jump[1][1]}ピクセルの位置まで下に動きます。写真のデータが届き始め、縦横の大きさが分かったので、ブラウザが写真の場所を空けたからです。この記録では、文字が表示されてから{((jump[1][0] - jump[0][0]) / 1000).toFixed(2)}秒後に動きました。写真が届くのが遅いほど、動くのも後になります。押そうとした瞬間に動けば、別のボタンを押してしまいます。
          </p>
          <CodeBlock title="app/views/events/show.html.erb（一部）" lang="erb" code={photoTagSized} />
          <p>
            <code>width</code> と <code>height</code>{' '}
            を書いておくと、ブラウザは縦横の比率を計算し、写真が届く前から場所を空けておきます。表示する大きさはCSSの <code>max-width: 100%</code> と <code>height: auto</code>{' '}
            で決まるので、画面からはみ出すことはありません。
          </p>
          {show('幅と高さを書いた結果を見る', open('size', 'next', 1))}
          <h3>HTMLとCSSを圧縮して送る</h3>
          <p>
            初めて開くときに文字の表示を遅らせていたのは、CSSの受信です。Nginxのgzipを有効にし、圧縮してから送るようにしました。
          </p>
          <CodeBlock title="/etc/nginx/nginx.conf（一部）" lang="nginx" code={extractRegion(pageConf, 'gzip')} />
          {show('gzipを有効にした結果を見る', open('gzip', 'first'))}
          <p>
            CSSは{kb(plain.css.sent)}から{kb(packed.css.sent)}に、HTMLは{kb(plain.html.sent)}から{kb(packed.html.sent)}になり、最初の表示は{seconds(plain.paint)}から{seconds(packed.paint)}に縮まりました。<code>gzip_types</code>{' '}
            を書かなければ、圧縮されるのはHTMLだけです。写真は保存するときにもう圧縮されているので、対象に加えても小さくなりません。
          </p>
          <p>
            <code>gzip_vary on</code> は、<code>Vary: Accept-Encoding</code> というヘッダーを付ける設定です。途中のサーバーがレスポンスを保存していても、圧縮した内容が、圧縮に対応していないブラウザに返らないようにします。
          </p>
          <h3>後から読み込むのは、画面の外にある写真だけにする</h3>
          <p>
            <code>loading=&quot;lazy&quot;</code>{' '}
            を付けた画像は、画面に近づくまでリクエストされません。一覧の下のほうにある写真に付けると、見ない人に送るデータを減らせます。
          </p>
          {show('ページの先頭の写真に付けた結果を見る', open('lazy', 'first'))}
          <p>
            先頭の写真に付けると、LCPは{seconds(largestOf('lazy', 'first'))}に延びました。その写真が画面の中にあるかどうかは、CSSを受信して配置を決めるまで分かりません。写真のリクエストはそれを待ってから送られます。最初の画面に入る写真には付けないでください。
          </p>
          <h3>アップロードされた写真をサーバーで縮小する</h3>
          <p>
            主催者が自分で写真を登録するサービスでは、開発者が1枚ずつ縮小することはできません。Active Storageのvariantを使うと、元のファイルを残したまま、指定した大きさの画像を作れます。
          </p>
          <CodeBlock title="app/models/event.rb（一部）" lang="rb" code={extractRegion(photoModel, 'photo')} />
          <CodeBlock title="app/views/events/show.html.erb（一部）" lang="erb" code={photoTag} />
          <p>
            <code>variable?</code>{' '}
            は、縮小できる画像が登録されているかを調べるメソッドです。写真のないイベントや、PDFを登録したイベントで <code>variant</code>{' '}
            を使うと例外が発生し、募集ページが500になります。
          </p>
          <p>
            <code>preprocessed: true</code>{' '}
            を付けると、アップロードした後にジョブが画像を作ります。Rails 7.1で追加された指定で、7.0までのアプリに書くと写真を表示できなくなります。付けなければ、最初に表示した人のリクエストの中で作るので、その人だけが待たされます。同じ写真を縮小すると、1枚に{variant.seconds}秒かかりました。
          </p>
          <p>
            サーバーには画像を処理するlibvipsのインストールも必要です。信頼できない人から画像を受け取るようになると、調べる脆弱性も増えます。第96章ではlibvipsを使うアプリだけが対象になる脆弱性を扱います。
          </p>
          <h3>実際のユーザーの値を集める</h3>
          <p>
            この記録は1つの条件で測った結果です。実際のユーザーは機種も回線もそれぞれ違います。本番の画面ではweb-vitalsというJavaScriptのライブラリなどで3つの値を集め、第77章のように目標を決めて確認します。サーバーのレスポンスタイムだけを監視していると、写真が原因の遅れには気づけません。
          </p>
          <Decision
            label="写真が並ぶ一覧の表示が遅い"
            hint="中古車の検索サイトで、一覧の表示が遅いという声が増えました。一覧には1枚3MBほどの写真が50枚並びます。Railsのログでは、一覧の処理は80ミリ秒で終わっています。どう対応しますか。"
            options={[
              [
                '一覧に合わせて写真を縮小し、画面の外の写真だけを後から読み込む',
                '一覧の写真は小さいので、1枚を数十KBにできます。最初に受信する枚数も減ります。幅と高さも書いておけば、写真が届いても位置はずれません。',
                true,
              ],
              [
                'Railsのサーバーを2倍に増やす',
                'Railsの処理はもともと短く、写真の受信にかかる時間は変わりません。料金だけが増えます。',
                false,
              ],
            ]}
          />
          <p>
            募集ページの表示は速くなりました。一方、予約の変更履歴も表示する名簿では、人数が増えるほど、発行するSQLの本数まで増えていきます。次の章では関連データの読み込み方を変えて、SQLの本数と取得した行数を比べます。
          </p>
        </>
      </Reading>
    </>
  )
}
