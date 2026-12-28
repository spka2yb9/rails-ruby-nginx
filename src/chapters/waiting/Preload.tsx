import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { Panel, usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { allocatorRequests, allocatorRows, pickMemory, pickStart, type LoadPick, type Place } from '../../labs/waiting/preload'
import { sceneOf, shortage, type Way } from '../../labs/waiting/memory'
import { LoadLab, MemoryLab, ShortageLab, StartLab, ViewerLab, type MemoryView, type ViewerView } from './PreloadLab'
import stock from '../../../examples/preload/app/models/stock.rb?raw'
import current from '../../../examples/preload/app/models/current.rb?raw'
import retained from '../../../examples/retained_objects/records.json'
import countCode from '../../../examples/retained_objects/count.rb?raw'
import searchHistory from '../../../examples/retained_objects/search_history.rb?raw'

const [shared, alone] = [pickMemory('yes', 'boot'), pickMemory('no', 'boot')]
const [stop, keep, lines, limit] = (['stop', 'continue', 'lines', 'limit'] as const).map(sceneOf)
const shortageFrom = shortage('stop')[0].from
/** 最初の強制終了から、ワーカーが起動し直すまでの秒数 */
const downtime = Math.round(stop.journal.find((j) => j.text.includes('booted in'))!.at - stop.kills[0].at)
/** 100回開いた後に多く残っていた行を、200回のときの数と並べる */
const retainedRows = retained.runs['100']
  .slice(0, 3)
  .map(([at, n]) => [<code key={at}>{at}</code>, `${n}個`, `${retained.runs['200'].find(([other]) => other === at)![1]}個`])
const [[asIsLine, asIsCount]] = retained.as_is
/** ワーカーのRSSの最大値 */
const peak = (s: ReturnType<typeof sceneOf>) =>
  Math.max(...s.processes.filter((p) => p.role !== 'master').map((p) => p.highest), ...s.kills.map((k) => k.rss))

export function Preload({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [load, setLoad] = useState<LoadPick>({ preload: 'no', eager: 'no' })
  const [memory, setMemory] = useState<MemoryView>({ preload: 'yes', step: 'boot' })
  const [place, setPlace] = useState<Place>('parent')
  const [viewer, setViewer] = useState<ViewerView>({ store: 'shared', scene: 'overlap' })
  const [way, setWay] = useState<Way>('stop')
  return (
    <>
      <Panel ref={panel}>
        {tab === 0 ? (
          <LoadLab pick={load} select={setLoad} />
        ) : tab === 1 ? (
          <MemoryLab view={memory} select={setMemory} />
        ) : tab === 2 ? (
          <StartLab place={place} select={setPlace} />
        ) : tab === 3 ? (
          <ViewerLab view={viewer} select={setViewer} />
        ) : (
          <ShortageLab way={way} select={setWay} />
        )}
      </Panel>
      <Reading id="65" tab={tab}>
        <>
          <h2>Railsを読み込むのは、マスタープロセスかワーカーか</h2>
          <p>
            第30章ではクラスのファイルを起動中にまとめて読み込む設定と、必要になったときに読み込む設定を比較しました。Pumaをクラスターモードで動かす場合は、アプリをどのプロセスで読み込むかも設定で変えられます。
          </p>
          <h3>マスタープロセスはforkでワーカーを作る</h3>
          <p>
            マスタープロセスがワーカーを作るときは、OSのforkという機能を使います。forkは実行中のプロセスを複製して、子プロセスを作る機能です。マスタープロセスがforkの前に読み込んだコードやデータは、ワーカーでもそのまま使えます。
          </p>
          {show('ワーカーがそれぞれ読み込む場合を見る', () => setLoad({ preload: 'no', eager: 'no' }))}
          <p>
            マスタープロセスはRailsを読み込む前にforkしたので、2つのワーカーが同じファイルを1回ずつ読み込みました。
            <code>eager_load</code> も <code>false</code> にしたため、<code>Event</code>{' '}
            クラスのファイルは最初のリクエストが届いてから読み込まれています。最初に画面を開いた人はこの読み込みにかかる時間も待つことになります。
          </p>
          <h3>アプリを読み込んでからforkする</h3>
          <p>
            <code>config/puma.rb</code> に <code>preload_app!</code>{' '}
            と書くと、マスタープロセスがアプリを読み込み、その後でforkします。この読み込み方をプリロードと呼びます。
          </p>
          <CodeBlock title="config/puma.rb" lang="rb" code={'workers 2\npreload_app!'} />
          {show('マスタープロセスがまとめて読み込む場合を見る', () =>
            setLoad({ preload: 'yes', eager: 'yes' }),
          )}
          <p>
            今度はマスタープロセスが1回だけ読み込み、ワーカーは読み込みが終わった状態で起動しました。ファイル名とクラス名が一致しないといった間違いも、ワーカーを作る前に見つかります。Puma
            7.0からは <code>workers</code> が2以上なら、書かなくても有効になります。
          </p>
          {show('preload_app! だけを有効にする', () => setLoad({ preload: 'yes', eager: 'no' }))}
          <p>
            この組み合わせでマスタープロセスが読み込んだのは、Railsとgemだけです。<code>Event</code>{' '}
            クラスは、最初のリクエストが届いた後に2つのワーカーが別々に読み込みました。2つの設定は役割が違うので、本番環境では両方を有効にします。
          </p>
          <Rows
            label="2つの設定で決まること"
            columns={['設定', '決まること', '設定ファイル']}
            rows={[
              [
                'config.eager_load',
                'クラスのファイルを起動中にまとめて読み込むかどうか',
                'config/environments/production.rb',
              ],
              ['preload_app!', 'アプリを読み込むのが、マスタープロセスかワーカーか', 'config/puma.rb'],
            ]}
          />
          <Hint>
            <code>preload_app!</code>{' '}
            が有効だと、ワーカーはマスタープロセスが読み込んだコードで動きます。マスタープロセスが古いコードを保持している間は、ワーカーだけを起動し直しても、古いコードのまま動きます。ワーカーを1つずつ再起動してデプロイするときは、この設定を無効にします。再起動の方法の選び方は第68章で扱います。
          </Hint>
          <Decision
            label="デプロイのたびに最初の画面が遅い"
            hint="図書館の予約サイトで、デプロイの直後に開いた人だけ、画面の表示に3秒かかります。preload_app! は有効です。どう対応しますか。"
            options={[
              [
                'ワーカーの数を増やす',
                'クラスのファイルを後から読み込むプロセスが増えます。最初のリクエストが遅いワーカーも、その数だけ増えます。',
                false,
              ],
              [
                '本番環境の eager_load が true になっているかを確認する',
                'false なら、クラスのファイルを最初のリクエストの処理中に読み込んでいます。true にするとマスタープロセスが起動中に読み込むので、ワーカーは読み込みが終わった状態で起動します。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>RSSを合計したら、実際より多く見えた</h2>
          <p>
            <code>app01</code>{' '}
            のメモリに余裕があるかを調べるため、Pumaの3つのプロセスのRSSを合計しました。RSSはプロセスが使っている物理メモリの量です。マスタープロセスが読み込む設定では合計
            {shared.rss}MB、ワーカーが読み込む設定では合計{alone.rss}
            MBでした。1回だけ読み込むほうがメモリを多く使っているように見えます。
          </p>
          {show('起動した後のメモリ使用量を見る', () => setMemory({ preload: 'yes', step: 'boot' }))}
          <h3>共有しているメモリを重複して数えない</h3>
          <p>
            RSSにはほかのプロセスと共有しているメモリも含まれます。3つのプロセスが共有しているメモリはどのRSSにも入っているので、合計すると同じメモリを3回数えることになります。
          </p>
          <p>
            PSSは共有しているメモリを、共有しているプロセスの数で割って数えた値です。複数のプロセスのメモリ使用量を合計するときは、PSSを使います。PSSの合計は
            {shared.pss}MBと{alone.pss}
            MBで、マスタープロセスが読み込む設定のほうが少なくなりました。
          </p>
          <p>
            <code>/proc/2102/smaps_rollup</code>{' '}
            は、PIDが2102のプロセスのメモリ使用量をまとめたファイルです。<code>grep</code> に <code>-E</code>{' '}
            を付けると、<code>(Rss|Pss)</code> のように、どちらかの文字列を含む行を検索できます。
          </p>
          <Shell
            title="PIDが2102のプロセスのRSSとPSSを表示する"
            code={"sudo grep -E '^(Rss|Pss):' /proc/2102/smaps_rollup"}
          />
          <h3>forkした後も、書き込むまではメモリを共有する</h3>
          <p>
            forkした直後は、マスタープロセスとワーカーが同じメモリを参照しています。どちらかが書き込むと、OSがその部分だけをコピーし、プロセスごとに別のメモリを割り当てます。この仕組みをコピーオンライトと呼びます。
          </p>
          <p>
            実習で測定したアプリは起動中に住所の一覧をメモリに読み込みます。この一覧を読んだ場合と書き換えた場合を、起動した後と比べてみましょう。
          </p>
          {show('住所の一覧を読んだ後と比べる', () => setMemory({ preload: 'yes', step: 'read' }))}
          <p>
            マスタープロセスが読み込んだ一覧を、2つのワーカーがすべて読みました。読むだけなら、メモリ使用量はほとんど変わりません。
          </p>
          {show('住所の一覧を書き換えた後と比べる', () => setMemory({ preload: 'yes', step: 'write' }))}
          <p>
            書き換えるとワーカーごとにコピーが作られるので、PSSの合計が増えます。この測定では書き換える前に、次に説明するGCも実行しました。書き換えで増えたのは、「GCの後」の
            {pickMemory('yes', 'gc').pss}MBから{pickMemory('yes', 'write').pss}MBまでの分です。
          </p>
          <h3>GCでも、共有しているメモリが減る</h3>
          <p>
            Rubyはどこからも参照されなくなったオブジェクトを自動で見つけ、そのメモリを再利用できるようにします。この仕組みがGC（ガベージコレクション）です。アプリのコードがデータを書き換えなくても、GCは空いた場所を記録するためにメモリに書き込みます。
          </p>
          {show('GCの後のメモリ使用量を見る', () => setMemory({ preload: 'yes', step: 'gc' }))}
          <p>
            GCを3回実行しただけで、PSSの合計が{shared.pss}MBから{pickMemory('yes', 'gc').pss}
            MBに増えました。起動した直後の値をもとにワーカーの数を決めると、動かし続けるうちにメモリが足りなくなることがあります。ワーカーの数は実際のリクエストを数時間処理した後の値をもとに決めます。
          </p>
          <h3>増え続けるメモリの原因</h3>
          <p>
            PSSが数時間で落ち着かず、何日も増え続けるアプリもあります。そのときはGCの後も使われているオブジェクトの数を <code>GC.stat(:heap_live_slots)</code>{' '}
            で調べ、2つの原因を区別します。Railsコンソールは別のプロセスなので、Pumaで動くコードから値をログに出力します。
          </p>
          <Rows
            label="メモリが増え続ける原因"
            columns={['原因', '起きていること', 'GCの後の heap_live_slots']}
            rows={[
              ['メモリリーク', '不要になったデータを、クラスの変数などが参照し続けている', '増え続ける'],
              ['メモリの断片化', '空いた場所が細かく分かれ、OSに返せない', 'ほとんど変わらない'],
            ]}
          />
          <h3>残ったオブジェクトを作った行を調べる</h3>
          <p>
            メモリリークなら、参照を残しているコードを探します。イベントの検索を変更したデプロイの後から、予約サービスのメモリが増え続けていました。<code>Gemfile</code> の{' '}
            <code>group :development</code> に <code>memory_profiler</code>{' '}
            というgemを追加し、ローカルのRailsコンソールから検索の画面を100回開いて、処理が終わった後も残っているオブジェクトを数えます。
          </p>
          <CodeBlock title="Railsコンソールで実行するコード" lang="rb" code={countCode} />
          <p>
            <code>app</code> はコンソールからアプリにリクエストを送るためのオブジェクトです。最初のホスト名は <code>www.example.com</code>{' '}
            で、開発環境のRailsは許可していないホスト名に403を返します。そのため <code>localhost</code>{' '}
            に変えています。数える前に1回開くのは、最初のリクエストでだけ作られるオブジェクトを除くためです。
          </p>
          <p>
            <code>top: 3</code> は一覧ごとに上位3件だけを表示する指定、<code>normalize_paths: true</code> はgemのファイルのパスを短く表示する指定です。出力のうち <code>retained objects by location</code>{' '}
            は、残ったオブジェクトの数を、作った行ごとに並べた部分です。<code>100.times</code> を <code>200.times</code>{' '}
            に変えた結果と比べます。
          </p>
          <Rows label="残ったオブジェクトを作った行と、その数" columns={['作った行', '100回開いた後', '200回開いた後']} rows={retainedRows} />
          <p>
            <code>app/models/search_history.rb</code>{' '}
            の5行目が作ったオブジェクトだけが、開いた回数と同じ数だけ残っています。gemとRubyの標準ライブラリの行は、回数を2倍にしても同じ数でした。
          </p>
          <CodeBlock title="app/models/search_history.rb" lang="rb" code={searchHistory} />
          <p>
            検索された言葉を後で調べるために、クラスの変数 <code>@words</code>{' '}
            に足していました。クラスはプロセスが終わるまで残るので、そこから参照される文字列もGCの対象になりません。言葉をテーブルに保存し、調べるときにSQLで読むように直します。ワーカーごとに別の一覧ができる問題もなくなります。
          </p>
          <p>
            表に並ぶのはオブジェクトを作った行で、参照を残している行とは違うことがあります。受け取った文字列を <code>{'@words << word'}</code>{' '}
            のようにそのまま足すと、URLを読み取るgemの行（<code>{asIsLine}</code>）に{asIsCount}
            個と表示されます。gemの行が回数に比例して増えたときは、その値を受け取って残しているコードをアプリの中で探します。
          </p>
          <p>
            ローカルで同じ画面を開いても増えないときは、本番環境のプロセスに残っているオブジェクトをすべてファイルに書き出す方法もあります。標準ライブラリの{' '}
            <code>objspace</code> を <code>require</code> してから <code>ObjectSpace.dump_all</code>{' '}
            を実行します。できたファイルをヒープダンプと呼びます。書き出している間はほかのスレッドも止まり、ファイルにはメールアドレスや認証情報なども入ります。転送先から外した1台のPumaの中で実行し、調べ終わったら削除します。
          </p>
          <h3>メモリの断片化を減らす設定</h3>
          <p>
            断片化は、複数のスレッドが大きさの違うデータを作っては捨てる処理で起こりやすくなります。多くのLinuxが使うglibcのメモリ割り当ては、スレッドの間で待ち合わせが起きないように領域を分けるので、空いた場所も分かれるからです。
          </p>
          <p>
            RailsのガイドはPumaを複数のスレッドで動かす場合に、メモリの割り当てをjemallocというライブラリに変えるように勧めています。Rails 7.2以降が生成するDockerfileで作ったコンテナは、最初からjemallocを使います。Capistranoでデプロイするサーバーでは <code>libjemalloc2</code> パッケージをインストールし、Pumaのユニットファイルに環境変数を追加します。
          </p>
          <CodeBlock
            title="/etc/systemd/system/puma.service.d/memory.conf"
            lang="systemd"
            code={'[Service]\nEnvironment=LD_PRELOAD=/usr/lib/x86_64-linux-gnu/libjemalloc.so.2'}
          />
          <p>
            ファイルを置いたら、<code>sudo systemctl daemon-reload</code>{' '}
            で読み込み、Pumaを再起動します。パスを間違えてもPumaはそのまま起動するので、jemallocが読み込まれたことを確認します。再起動した後のPIDが2310なら、<code>sudo grep jemalloc /proc/2310/maps</code>{' '}
            で行が表示されます。<code>maps</code> は、プロセスがメモリに読み込んだファイルの一覧です。
          </p>
          <p>
            効果はアプリによって違います。名簿をJSONで返す小さなアプリを5本のスレッドで動かし、続けて{allocatorRequests.toLocaleString('ja-JP')}
            件のリクエストを処理した結果は次のとおりです。<code>MALLOC_ARENA_MAX=2</code>{' '}
            はglibcのメモリ割り当てのまま、分ける領域を2つまでに制限する環境変数です。
          </p>
          <Rows label="メモリの割り当て方と、PumaのRSS" columns={['割り当て方', '起動した後', 'リクエストを処理した後']} rows={allocatorRows} />
          <p>
            数秒間の測定では、jemallocのほうが多く使っていました。勧められている設定でも、短い測定では効果を判断できません。設定を変える前と後で、実際のリクエストを数日処理した後のPSSとレスポンスタイムを比べてから決めます。
          </p>
          <Decision
            label="ワーカーを増やせるか"
            hint="通販サイトのサーバーは、メモリが2GBです。ワーカー2つで起動した直後に測定すると、PSSの合計は900MBでした。ワーカーを4つに増やしますか。"
            options={[
              [
                '900MBの2倍は2GBに収まるので、4つにする',
                '共有しているメモリは動かし続けるうちに減ります。同時に開く画面が増えると、リクエストごとに作るデータも増えます。メモリが足りなくなると、OSがプロセスを強制終了することがあります。',
                false,
              ],
              [
                'アクセスが集中する時間を過ぎた後の値を測ってから決める',
                'ワーカー2つのまま1日動かし、PSSが増えて落ち着いた値を調べます。その値をもとに、NginxとOSが使う分も残してワーカーの数を決めます。',
                true,
              ],
            ]}
          />
        </>
        <>
          <h2>双眼鏡の在庫を問い合わせたら、望遠鏡のレスポンスが返ってきた</h2>
          <p>
            貸し出す双眼鏡の在庫は別のサーバー（在庫サーバー）に問い合わせます。問い合わせのたびに接続すると時間がかかるので、起動時に接続を1つ作り、使い回すことにしました。
          </p>
          <CodeBlock
            title="app/models/stock.rb（クラスメソッドの部分）"
            lang="rb"
            code={extractRegion(stock, 'stock')}
          />
          <p>
            <code>TCPSocket.new</code> で在庫サーバーに接続し、<code>puts</code> で品名を送ります。
            <code>gets</code> はレスポンスを1行受け取るメソッドです。
          </p>
          <p>
            ローカルでは問題がありませんでした。ところが本番環境で <code>preload_app!</code>{' '}
            を有効にすると、問い合わせた品とは別の品のレスポンスが返ってくることがありました。
          </p>
          {show('マスタープロセスで接続を作った場合を見る', () => setPlace('parent'))}
          <p>
            マスタープロセスが作った接続も、forkで両方のワーカーに引き継がれます。接続は1つしかないので、2つのワーカーが同じ接続からレスポンスを読み取ります。
            {pickStart('parent').asked}件のうち{pickStart('parent').wrong}
            件では、先に読み取ったワーカーがもう一方のワーカー宛てのレスポンスを受け取りました。
          </p>
          <h3>スレッドは引き継がれない</h3>
          <p>
            同じ場所で、空席数を一定の間隔で数え直すスレッドも <code>Vacancy.start</code>{' '}
            で起動していました。このスレッドはどちらのワーカーでも止まっています。forkで作った子プロセスに残るのは、forkを呼び出したスレッドだけだからです。変数の値は残るので、ワーカーは古い空席数を返し続けます。
          </p>
          <p>アプリの読み込み中に起動したスレッドがあると、Pumaは起動時のログに警告を出力します。</p>
          <h3>ワーカーの起動時に用意する</h3>
          <p>
            Pumaには決まったタイミングでコードを実行するフックがあります。<code>before_worker_boot</code>{' '}
            に書いたコードは、それぞれのワーカーがリクエストを受け付ける前に実行されます。
          </p>
          {show('ワーカーごとに用意した場合を見る', () => setPlace('worker'))}
          <p>
            ワーカーごとに接続を作ったので、別の品のレスポンスを受け取ることはなくなりました。スレッドもそれぞれのワーカーで動いています。
          </p>
          <p>
            この例ではリクエストを処理するスレッドを、ワーカーごとに1本にしています。スレッドが複数あると、同じワーカーの中でも1つの接続を同時に使うことになります。その場合はスレッドごとに接続を分けます。
          </p>
          <p>次の表はよく使うフックを、実行される順に並べたものです。</p>
          <Rows
            label="フックが実行されるタイミング"
            columns={['フック', '実行するプロセスとタイミング', '用途の例']}
            rows={[
              [
                'before_fork',
                'マスタープロセスがワーカーを作る前に1回',
                'マスタープロセスで作った接続を閉じる',
              ],
              [
                'before_worker_boot',
                '各ワーカーがリクエストを受け付ける前',
                '接続を作る、スレッドを起動する',
              ],
              ['before_worker_shutdown', '各ワーカーが終了する前', '起動したスレッドを止める'],
            ]}
          />
          <p>
            Active RecordのDBコネクションと、Sidekiqが使うRedisのコネクションは、forkを検知して作り直されます。フックに書く必要があるのは、自分で作った接続とスレッドです。
          </p>
          <Hint>
            <code>before_worker_boot</code> と <code>before_worker_shutdown</code>{' '}
            はPuma 7.0からの名前です。Puma 6までは <code>on_worker_boot</code>、<code>on_worker_shutdown</code>{' '}
            と書きます。以前の名前はPuma 7でも使えますが、起動するときに警告が出ます。
          </Hint>
          <Decision
            label="どこで接続を作るか"
            hint="会議室の予約アプリで、入退室を管理する機器との接続を使い回します。Pumaの設定が変わっても、別のワーカー宛てのレスポンスを受け取らないようにするには、どうしますか。"
            options={[
              [
                '初めて使うときに作り、作ったプロセスのPIDと一緒に保持する',
                '保持しているPIDが今のプロセスと違えば、接続を作り直します。Pumaの設定に関係なく、ジョブのサーバーやコンソールでも同じように動きます。',
                true,
              ],
              [
                'アプリの起動時に作り、preload_app! は使わない',
                '今の構成では動きます。ただし、Puma 7.0からはワーカーが2つ以上なら、書かなくても preload_app! が有効になります。ワーカーを増やした人が気づかずに同じ問題を起こす場合があります。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>伊藤さんの画面に、青木さんの名前が表示された</h2>
          <p>
            予約の履歴に「誰が変更したか」を残すため、ログイン中のユーザーの名前をどのコードからでも参照できるようにしました。名前をクラスの変数に保存したところ、2人が同時に開いたときに別の人の名前が表示されました。
          </p>
          {show('クラスの変数に保存した場合を見る', () => setViewer({ store: 'shared', scene: 'overlap' }))}
          <p>
            伊藤さんのリクエストの処理が続いている間に、青木さんのリクエストの処理が別のスレッドで始まりました。同じプロセスのスレッドはクラスを共有しているので、伊藤さんの名前は後から保存した青木さんの名前で上書きされます。ローカルでは1人で画面を開いて確認していたので、この問題に気づけませんでした。
          </p>
          <h3>スレッドごとに分けても、前の人の値が残る</h3>
          <p>
            <code>Thread.current[:name]</code>{' '}
            に保存すると、値はスレッドごとに分かれます。2人が同時に開いても、それぞれの名前が正しく表示されます。
          </p>
          {show('同じスレッドで、次の人が開いた場合を見る', () =>
            setViewer({ store: 'thread', scene: 'after' }),
          )}
          <p>
            Pumaは同じスレッドで次のリクエストも処理します。伊藤さんのリクエストが終わっても値は残るので、ログインしていない人の画面に伊藤さんの名前が表示されました。
          </p>
          <h3>リクエストごとに値をリセットする</h3>
          <p>
            Railsにはリクエストごとの値を保存する <code>ActiveSupport::CurrentAttributes</code>{' '}
            が用意されています。継承したクラスの <code>attribute</code> に名前を書くと、
            <code>Current.account_name</code> で値を保存したり、読み取ったりできます。
          </p>
          <CodeBlock title="app/models/current.rb" lang="rb" code={extractRegion(current, 'current')} />
          {show('CurrentAttributes を使った場合を見る', () =>
            setViewer({ store: 'current', scene: 'after' }),
          )}
          <p>
            <code>Current</code>{' '}
            に保存した値は、Railsがリクエストの前後にリセットします。2人が同時に開いた場合も、続けて別の人が開いた場合も、別の人の名前は表示されません。
          </p>
          <p>
            値をリセットするのは、RailsのExecutorです。Executorはリクエストやジョブの処理をラップし、処理の前後に決まったコードを実行します。使い終わったDBコネクションもこのときに返却します。
          </p>
          <p>
            自分で起動したスレッドの処理はExecutorでラップされません。その中でRailsの機能を使うなら、
            <code>Rails.application.executor.wrap</code> を自分で書きます。次の例は <code>Thread.new</code>{' '}
            で新しいスレッドを起動し、すべてのイベントの空席数を数え直す処理です。
          </p>
          <CodeBlock
            title="自分で起動したスレッドでRailsの機能を使う例"
            lang="rb"
            code={
              'Thread.new do\n  Rails.application.executor.wrap do\n    Event.find_each { |event| event.recount_vacancy }\n  end\nend'
            }
          />
          <Hint>
            <code>Current</code>{' '}
            に保存するのは、ログイン中のユーザーやリクエストIDのように、多くの処理で使う少数の値にします。イベントや予約まで入れると、メソッドがどの値を必要とするのかをコードから読み取れなくなります。引数で渡せる値は引数で渡します。
          </Hint>
          <Decision
            label="集計の途中の値を保存する場所"
            hint="倉庫の在庫画面で、品目ごとの集計結果をクラスの変数に足しています。ときどき合計が合いません。どう修正しますか。"
            options={[
              [
                '集計用のオブジェクトをリクエストごとに作り、結果を返す',
                '値を保持するのは、そのリクエストだけです。スレッドの数やPumaの設定が変わっても、別の人の集計と混ざりません。',
                true,
              ],
              [
                '保存する場所を Thread.current に変える',
                '同時に開いた人の集計とは混ざりません。ただし、同じスレッドが前に処理したリクエストの値に、次のリクエストの集計が足されることがあります。',
                false,
              ],
            ]}
          />
        </>
        <>
          <h2>CSVを出力したら、募集ページまで502になった</h2>
          <p>
            7月10日の受付開始に備えて、<code>app01</code>{' '}
            のワーカーを2つから4つに増やす案が出ました。本番環境の設定を変える前に、メモリが2GBの使い捨ての仮想マシンで試します。募集ページを0.2秒ごとに開きながら、経理の担当者が使う画面で、3年分の売上の明細30万件をCSVに出力しました。ダウンロードがなかなか始まらないので、続けて4回クリックした場合を想定しています。
          </p>
          <p>
            出力を始めてから約{Math.round(shortageFrom - 2)}秒後には、空きメモリが100MBを下回りました。募集ページを{stop.pages.total}
            回開いたうち、1秒以内に表示できたのは{stop.pages.fast}回だけです。{stop.pages.failed}回は502でした。
          </p>
          <h3>OSがプロセスを強制終了する</h3>
          <p>
            空きメモリがなくなると、Linuxはプロセスを選んで強制終了し、そのメモリを空けます。この仕組みをOOM
            Killerと呼びます。選ばれやすいのはメモリを多く使っているプロセスです。ここではCSVを作っていたワーカーが選ばれました。
          </p>
          <p>
            強制終了にはKILLシグナルが使われるので、ワーカーはログを出力する前に終了します。Railsのログには処理の開始を表す{' '}
            <code>Started</code> だけが残り、<code>Completed</code>{' '}
            も例外も記録されません。強制終了されたプロセスはカーネルのログで調べます。
          </p>
          <Shell title="OOM Killerが強制終了したプロセスを調べる" code={"sudo journalctl -k --grep 'killed process'"} />
          <p>
            <code>-k</code> はカーネルのログだけを表示する指定です。<code>anon-rss</code>{' '}
            はファイルを読み込んだ分を除いた、そのプロセスのメモリ使用量です。この記録では{stop.kills[0].rss}MBでした。
          </p>
          <p>
            空きメモリがなくなっても、すぐに強制終了されるとは限りません。この記録では最初の強制終了まで
            {Math.round(stop.kills[0].at - shortageFrom)}秒かかりました。その間、OSは実行中のプログラムのファイルまでメモリから消し、必要になるたびにディスクから読み直します。Pumaだけでなく、サーバー全体がほとんど応答しなくなります。
          </p>
          <h3>ワーカー1つの終了で、Puma全体が止まった</h3>
          <p>
            第64章ではワーカーを1つ強制終了しても、マスタープロセスが代わりのワーカーを起動しました。今回はPuma全体が停止しています。停止させたのはsystemdです。サービスのプロセスが1つでもOOM
            Killerに強制終了されると、systemdは残りのプロセスも停止します。第23章で <code>Restart=on-failure</code>{' '}
            を設定したので、Pumaは3秒後に起動し直しました。ただし、最初の強制終了からワーカーが起動し直すまでに約{downtime}
            秒かかっています。{stop.pages.failed}回の502のほとんどは、この間に返りました。
          </p>
          <p>
            残りのワーカーで処理を続けるなら、<code>OOMPolicy=continue</code> を設定します。
          </p>
          <CodeBlock
            title="/etc/systemd/system/puma.service.d/oom.conf"
            lang="systemd"
            code={'[Service]\nOOMPolicy=continue'}
          />
          {show('OOMPolicy=continue の結果を見る', () => setWay('continue'))}
          <p>
            今度は強制終了されたワーカーだけが入れ替わりました。募集ページの502は{keep.pages.failed}
            回です。それでも、強制終了されたワーカーが作っていたCSVは失われます。空きメモリが少ない間は、募集ページの表示に最長で
            {Math.round(keep.pages.slowest)}秒かかりました。
          </p>
          <h3>使うメモリを減らす</h3>
          <p>
            原因は30万件の明細をすべて読み込み、1つの長い文字列にしてから返すコードです。第60章の <code>send_stream</code>{' '}
            と同じように、作った行から順に送信するコードに変えて、同じ操作を試します。
          </p>
          {show('順に送信した結果を見る', () => setWay('lines'))}
          <p>
            4件のCSVをすべて保存でき、募集ページの502もなくなりました。ワーカーのRSSは最大で{peak(lines)}
            MBです。1つの文字列にしてから返すコードでは、最大で{peak(stop)}MBでした。
          </p>
          <h3>ワーカーの数をメモリから決める</h3>
          <p>コードを直さず、ワーカーの数だけを2つに戻した場合も試しました。</p>
          {show('ワーカーを2つにした結果を見る', () => setWay('two'))}
          <p>
            それでもメモリは足りなくなり、ワーカーが強制終了されています。使うメモリの量はワーカーの数だけでなく、同時に処理するリクエストの内容でも変わるからです。
          </p>
          <p>
            先にコードを直してから、ワーカーの数を計算します。たとえばメモリが2GBで、OSとNginxなどが400MB、混雑した時間のPSSがプロセス1つあたり300MBなら、マスタープロセスを含めて5つで1,500MBです。残りは約150MBしかないので、CSVの出力のように一時的に増える分も考えると、ワーカーを4つに増やすのは危険です。<code>app01</code>{' '}
            ではCSVのコードを直したうえで、ワーカーを2つのままにしました。
          </p>
          <h3>Pumaが使えるメモリの上限を決める</h3>
          <p>
            <code>MemoryMax</code>{' '}
            を設定すると、Pumaのプロセスの合計が上限に達したときに、その中から強制終了するプロセスが選ばれます。
          </p>
          <CodeBlock
            title="/etc/systemd/system/puma.service.d/oom.conf"
            lang="systemd"
            code={'[Service]\nOOMPolicy=continue\nMemoryMax=1200M'}
          />
          {show('上限を1,200MBにした結果を見る', () => setWay('limit'))}
          <p>
            CSVは{limit.exports.filter((e) => e.status !== '200').length}件が失敗しましたが、募集ページの502は{limit.pages.failed}
            回でした。サーバー全体では空きメモリが{limit.lowest}
            MB残っていたので、OSがプログラムのファイルをディスクから読み直す状態にもなりません。コンテナに設定したメモリの上限を超えたときも、同じように強制終了されます。カーネルのログは{' '}
            <code>Memory cgroup out of memory</code> で始まります。
          </p>
          <Hint>
            スワップはメモリに入りきらない内容を一時的に保存するディスクの領域です。用意しておくと、メモリが足りなくなったときに、使われていない内容をディスクに移せます。よく使う内容まで移るほど不足すると、強制終了はされなくても、処理がとても遅くなります。この記録の仮想マシンには、スワップがありません。
          </Hint>
          <h3>ワーカーを定期的に再起動する前に</h3>
          <p>
            <code>puma_worker_killer</code>{' '}
            というgemは、メモリ使用量が決めた量を超えたワーカーを終了させたり、ワーカーを一定時間ごとに順番に再起動したりします。READMEの最初には原因を直すまでの一時的な対処だと書かれています。ワーカーを起動し直すたびにCPUも使うので、使う期限を決め、その間に原因を調べます。
          </p>
          <Decision
            label="週に1度、ワーカーが強制終了される"
            hint="図書館の予約サイトで、週に1度、ワーカーがOOM Killerに強制終了されます。メモリを2GBから4GBに増やしても続き、カーネルのログの anon-rss は1.5GBから3GBに増えました。次に何をしますか。"
            options={[
              [
                'メモリを8GBに増やして様子を見る',
                'メモリを2倍にしたときも、増やした分まで使い切りました。原因のリクエストが残っているので、同じことが起きる可能性が高く、料金だけが増えます。',
                false,
              ],
              [
                '強制終了の前に始まり、Completed がないリクエストを探す',
                '1つのワーカーだけが何GBも使うのは、大量のデータを読み込む処理があるからだと考えられます。Railsのログからリクエストを見つけ、読み込んだ件数と書き出し方を調べます。',
                true,
              ],
            ]}
          />
          <p>
            メモリに余裕があっても、使えるDBコネクションの数には別の上限があります。次の章では、コネクションが足りなくなったときに、リクエストがどこで待つかを調べます。
          </p>
        </>
      </Reading>
    </>
  )
}
