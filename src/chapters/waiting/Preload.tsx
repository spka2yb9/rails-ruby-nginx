import { useState } from 'react'
import type { ChapterProps } from '../../desk'
import { Hint, Reading } from '../../components/Lesson'
import { CodeBlock, extractRegion, Shell } from '../../components/code'
import { usePanel } from '../../components/Lab'
import { Decision, Rows } from '../../components/Workshop'
import { pickMemory, pickStart, type LoadPick, type Place } from '../../labs/waiting/preload'
import { LoadLab, MemoryLab, StartLab, ViewerLab, type MemoryView, type ViewerView } from './PreloadLab'
import stock from '../../../examples/preload/app/models/stock.rb?raw'
import current from '../../../examples/preload/app/models/current.rb?raw'

const [shared, alone] = [pickMemory('yes', 'boot'), pickMemory('no', 'boot')]

export function Preload({ tab }: ChapterProps) {
  const { panel, show } = usePanel()
  const [load, setLoad] = useState<LoadPick>({ preload: 'no', eager: 'no' })
  const [memory, setMemory] = useState<MemoryView>({ preload: 'yes', step: 'boot' })
  const [place, setPlace] = useState<Place>('parent')
  const [viewer, setViewer] = useState<ViewerView>({ store: 'shared', scene: 'overlap' })
  return (
    <>
      <div className="server-panel" ref={panel} tabIndex={-1}>
        {tab === 0 ? (
          <LoadLab pick={load} select={setLoad} />
        ) : tab === 1 ? (
          <MemoryLab view={memory} select={setMemory} />
        ) : tab === 2 ? (
          <StartLab place={place} select={setPlace} />
        ) : (
          <ViewerLab view={viewer} select={setViewer} />
        )}
      </div>
      <Reading id="51" tab={tab}>
        <>
          <h2>Railsを読み込むのは、マスタープロセスかワーカーか</h2>
          <p>
            第28章ではクラスのファイルを起動中にまとめて読み込む設定と、必要になったときに読み込む設定を比較しました。Pumaをクラスタモードで動かす場合は、アプリをどのプロセスで読み込むかも設定で変えられます。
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
            7.2.0では <code>workers</code> が2以上なら、書かなくても <code>preload_app!</code>{' '}
            が有効になります。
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
            が有効だと、ワーカーはマスタープロセスが読み込んだコードで動きます。マスタープロセスが古いコードを保持している間は、ワーカーだけを起動し直しても、古いコードのまま動きます。どの再起動方法を選ぶかは第54章で扱います。
          </Hint>
          <Decision
            label="デプロイのたびに最初の画面が遅い"
            hint="図書館の予約サイトで、デプロイの直後に開いた人だけ、画面の表示に3秒かかります。preload_app! は有効です。どう対応しますか。"
            options={[
              [
                'ワーカーの数を増やす',
                'クラスのファイルを後から読み込むプロセスが増えます。最初のリクエストが遅いワーカーも、その数だけ増えます。',
              ],
              [
                '本番環境の eager_load が true になっているかを確認する',
                'false なら、クラスのファイルを最初のリクエストの処理中に読み込んでいます。true にするとマスタープロセスが起動中に読み込むので、ワーカーは読み込みが終わった状態で起動します。',
              ],
            ]}
          />
        </>
        <>
          <h2>RSSを合計したら、実際より多く見えた</h2>
          <p>
            <code>app01</code>{' '}
            のメモリに余裕があるかを調べるため、Pumaの3つのプロセスのRSSを合計しました。RSSは、プロセスが使っている物理メモリの量です。マスタープロセスが読み込む設定では合計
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
            上の画面で測定したアプリは起動中に住所の一覧をメモリに読み込みます。この一覧を読んだ場合と書き換えた場合を、起動した後と比べてみましょう。
          </p>
          {show('住所の一覧を読んだ後と比べる', () => setMemory({ preload: 'yes', step: 'read' }))}
          <p>
            マスタープロセスが読み込んだ一覧を、2つのワーカーがすべて読みました。読むだけなら、メモリ使用量はほとんど変わりません。
          </p>
          {show('住所の一覧を書き換えた後と比べる', () => setMemory({ preload: 'yes', step: 'write' }))}
          <p>
            書き換えるとワーカーごとにコピーが作られるので、PSSの合計が増えます。この測定では、書き換える前に、次に説明するGCも実行しました。書き換えで増えたのは、「GCの後」の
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
          <Decision
            label="ワーカーを増やせるか"
            hint="通販サイトのサーバーは、メモリが2GBです。ワーカー2つで起動した直後に測定すると、PSSの合計は900MBでした。ワーカーを4つに増やしますか。"
            options={[
              [
                '900MBの2倍は2GBに収まるので、4つにする',
                '共有しているメモリは動かし続けるうちに減ります。同時に開く画面が増えると、リクエストごとに作るデータも増えます。メモリが足りなくなると、OSがプロセスを強制終了することがあります。',
              ],
              [
                'アクセスが集中する時間を過ぎた後の値を測ってから決める',
                'ワーカー2つのまま1日動かし、PSSが増えて落ち着いた値を調べます。その値をもとに、NginxとOSが使う分も残してワーカーの数を決めます。',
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
            この例のPumaは、リクエストを処理するスレッドをワーカーごとに1本にしています。スレッドが複数あると、同じワーカーの中でも1つの接続を同時に使うことになります。その場合は、スレッドごとに接続を分けます。
          </p>
          <p>次の表は、よく使うフックを実行される順に並べたものです。</p>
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
          <Hint>
            古い記事に出てくる <code>on_worker_boot</code> は、<code>before_worker_boot</code>{' '}
            の以前の名前です。Active
            RecordのDBコネクションと、Sidekiqが使うRedisのコネクションは、forkを検知して作り直されます。フックに書く必要があるのは、自分で作った接続とスレッドです。
          </Hint>
          <Decision
            label="どこで接続を作るか"
            hint="会議室の予約アプリで、入退室を管理する機器との接続を使い回します。Pumaの設定が変わっても、別のワーカー宛てのレスポンスを受け取らないようにするには、どうしますか。"
            options={[
              [
                'アプリの起動時に作り、preload_app! は使わない',
                '今の構成では動きます。ただし、Puma 7.2.0はワーカーが2つ以上なら、書かなくても preload_app! が有効になります。ワーカーを増やした人が気づかずに同じ問題を起こす場合があります。',
              ],
              [
                '初めて使うときに作り、作ったプロセスのPIDと一緒に保持する',
                '保持しているPIDが今のプロセスと違えば、接続を作り直します。Pumaの設定に関係なく、ジョブのサーバーやコンソールでも同じように動きます。',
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
                '保存する場所を Thread.current に変える',
                '同時に開いた人の集計とは混ざりません。ただし、同じスレッドが前に処理したリクエストの値に、次のリクエストの集計が足されることがあります。',
              ],
              [
                '集計用のオブジェクトをリクエストごとに作り、結果を返す',
                '値を保持するのは、そのリクエストだけです。スレッドの数やPumaの設定が変わっても、別の人の集計と混ざりません。',
              ],
            ]}
          />
          <p>
            Executorはリクエストの終わりに、DBコネクションも返却します。次の章では、そのコネクションが足りなくなったときに、リクエストがどこで待つかを調べます。
          </p>
        </>
      </Reading>
    </>
  )
}
